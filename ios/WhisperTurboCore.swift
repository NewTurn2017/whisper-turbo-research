import Foundation
import CoreML
import AVFoundation
import Accelerate

/**
 * Whisper-Turbo Core implementation for iOS
 * Uses CoreML for hardware acceleration on Apple Silicon
 */
class WhisperTurboCore {
    
    // MARK: - Constants
    private let sampleRate: Double = 16000
    private let chunkSizeMs: Int = 500
    private let overlapMs: Int = 100
    private let maxAudioLength: Int = 30
    private let melBins: Int = 80
    
    // MARK: - Properties
    private var model: WhisperTurboModel?
    private let audioBuffer = CircularAudioBuffer(capacity: 32000) // 2 seconds
    private let vadProcessor = VADProcessor()
    private var isProcessing = false
    
    // MARK: - Callbacks
    var onTranscription: ((TranscriptionResult) -> Void)?
    
    // MARK: - Types
    struct TranscriptionResult {
        let text: String
        let language: String
        let timestamp: TimeInterval
        let confidence: Float
        let isPartial: Bool
    }
    
    // MARK: - Initialization
    init() {
        setupAudioSession()
    }
    
    /**
     * Initialize the Whisper-Turbo model with CoreML optimization
     */
    func initialize() async throws {
        do {
            // Load CoreML model
            let config = MLModelConfiguration()
            config.computeUnits = .all // Use Neural Engine when available
            config.allowLowPrecisionAccumulationOnGPU = true
            
            // Load quantized model
            guard let modelURL = Bundle.main.url(forResource: "WhisperTurboInt8", 
                                                withExtension: "mlmodelc") else {
                throw WhisperError.modelNotFound
            }
            
            model = try await WhisperTurboModel.load(
                contentsOf: modelURL,
                configuration: config
            )
            
            // Warm up model
            await warmUpModel()
            
            print("WhisperTurbo initialized successfully")
            
        } catch {
            throw WhisperError.initializationFailed(error.localizedDescription)
        }
    }
    
    /**
     * Process streaming audio with overlapping chunks
     */
    func processStreamingAudio(_ audioData: Data) {
        guard !isProcessing else { return }
        
        // Convert data to float samples
        let floatSamples = convertDataToFloat(audioData)
        
        // Add to buffer
        audioBuffer.write(floatSamples)
        
        // Check if we have enough data
        let chunkSize = Int(sampleRate) * chunkSizeMs / 1000
        
        if audioBuffer.availableData >= chunkSize {
            let chunk = audioBuffer.read(count: chunkSize)
            
            // Apply VAD
            if vadProcessor.isSpeech(chunk) {
                Task {
                    await processAudioChunk(chunk)
                }
            }
        }
    }
    
    /**
     * Core inference function with CoreML
     */
    private func processAudioChunk(_ audioChunk: [Float]) async {
        isProcessing = true
        defer { isProcessing = false }
        
        let startTime = CFAbsoluteTimeGetCurrent()
        
        do {
            // Prepare input features
            let features = prepareFeatures(from: audioChunk)
            
            // Create model input
            guard let model = model else {
                throw WhisperError.modelNotLoaded
            }
            
            let input = try WhisperTurboModelInput(
                audioFeatures: features
            )
            
            // Run inference
            let output = try await model.prediction(input: input)
            
            // Process output
            let result = processModelOutput(output)
            
            // Calculate metrics
            let inferenceTime = CFAbsoluteTimeGetCurrent() - startTime
            logPerformance(inferenceTime: inferenceTime, audioLength: audioChunk.count)
            
            // Notify result
            DispatchQueue.main.async { [weak self] in
                self?.onTranscription?(result)
            }
            
        } catch {
            print("Inference error: \(error)")
            
            let errorResult = TranscriptionResult(
                text: "",
                language: "error",
                timestamp: Date().timeIntervalSince1970,
                confidence: 0,
                isPartial: true
            )
            
            DispatchQueue.main.async { [weak self] in
                self?.onTranscription?(errorResult)
            }
        }
    }
    
    /**
     * Prepare mel-spectrogram features for model input
     */
    private func prepareFeatures(from audio: [Float]) -> MLMultiArray {
        // Apply pre-emphasis
        let emphasized = applyPreEmphasis(audio)
        
        // Compute mel-spectrogram
        let melSpectrogram = computeMelSpectrogram(emphasized)
        
        // Normalize
        let normalized = normalize(melSpectrogram)
        
        // Convert to MLMultiArray
        let shape = [1, melBins, normalized[0].count] as [NSNumber]
        guard let mlArray = try? MLMultiArray(shape: shape, dataType: .float32) else {
            fatalError("Failed to create MLMultiArray")
        }
        
        // Fill array
        var index = 0
        for i in 0..<melBins {
            for j in 0..<normalized[i].count {
                mlArray[index] = NSNumber(value: normalized[i][j])
                index += 1
            }
        }
        
        return mlArray
    }
    
    /**
     * Apply pre-emphasis filter
     */
    private func applyPreEmphasis(_ audio: [Float], coefficient: Float = 0.97) -> [Float] {
        var result = [Float](repeating: 0, count: audio.count)
        result[0] = audio[0]
        
        for i in 1..<audio.count {
            result[i] = audio[i] - coefficient * audio[i - 1]
        }
        
        return result
    }
    
    /**
     * Compute mel-spectrogram using Accelerate framework
     */
    private func computeMelSpectrogram(_ audio: [Float]) -> [[Float]] {
        let frameSize = 400  // 25ms @ 16kHz
        let hopSize = 160    // 10ms @ 16kHz
        let fftSize = 512
        
        let numFrames = (audio.count - frameSize) / hopSize + 1
        var melSpectrogram = [[Float]](repeating: [Float](repeating: 0, count: numFrames), 
                                      count: melBins)
        
        // Setup FFT
        guard let fftSetup = vDSP_DFT_zrop_CreateSetup(
            nil,
            vDSP_Length(fftSize),
            vDSP_DFT_Direction.FORWARD
        ) else {
            return melSpectrogram
        }
        defer { vDSP_DFT_DestroySetup(fftSetup) }
        
        for frameIdx in 0..<numFrames {
            let startIdx = frameIdx * hopSize
            let endIdx = min(startIdx + frameSize, audio.count)
            
            // Extract frame
            let frame = Array(audio[startIdx..<endIdx])
            
            // Apply Hamming window
            let windowed = applyHammingWindow(frame)
            
            // Compute FFT using Accelerate
            var real = [Float](windowed)
            var imag = [Float](repeating: 0, count: windowed.count)
            var splitComplex = DSPSplitComplex(realp: &real, imagp: &imag)
            
            vDSP_DFT_Execute(fftSetup, 
                           &splitComplex.realp, &splitComplex.imagp,
                           &splitComplex.realp, &splitComplex.imagp)
            
            // Compute magnitude spectrum
            var magnitudes = [Float](repeating: 0, count: fftSize/2 + 1)
            vDSP_zvmags(&splitComplex, 1, &magnitudes, 1, vDSP_Length(magnitudes.count))
            
            // Convert to mel scale
            let melFrame = linearToMelScale(magnitudes)
            
            // Store in spectrogram
            for bin in 0..<melBins {
                melSpectrogram[bin][frameIdx] = melFrame[bin]
            }
        }
        
        return melSpectrogram
    }
    
    /**
     * Apply Hamming window
     */
    private func applyHammingWindow(_ frame: [Float]) -> [Float] {
        var windowed = [Float](repeating: 0, count: frame.count)
        let n = frame.count
        
        for i in 0..<n {
            let window = 0.54 - 0.46 * cos(2 * .pi * Double(i) / Double(n - 1))
            windowed[i] = frame[i] * Float(window)
        }
        
        return windowed
    }
    
    /**
     * Convert linear frequency to mel scale
     */
    private func linearToMelScale(_ spectrum: [Float]) -> [Float] {
        var melBins = [Float](repeating: 0, count: self.melBins)
        
        // Create mel filter bank
        let melFilterBank = createMelFilterBank(
            numFilters: self.melBins,
            fftSize: spectrum.count * 2 - 2,
            sampleRate: Float(sampleRate)
        )
        
        // Apply mel filter bank
        for i in 0..<self.melBins {
            var sum: Float = 0
            for j in 0..<spectrum.count {
                sum += spectrum[j] * melFilterBank[i][j]
            }
            melBins[i] = log10(max(sum, 1e-10))
        }
        
        return melBins
    }
    
    /**
     * Create mel filter bank
     */
    private func createMelFilterBank(numFilters: Int, fftSize: Int, sampleRate: Float) -> [[Float]] {
        let lowFreq: Float = 0
        let highFreq = sampleRate / 2
        
        // Convert to mel scale
        let lowMel = 2595 * log10(1 + lowFreq / 700)
        let highMel = 2595 * log10(1 + highFreq / 700)
        
        // Create equally spaced points in mel scale
        let melPoints = (0...numFilters+1).map { i in
            lowMel + Float(i) * (highMel - lowMel) / Float(numFilters + 1)
        }
        
        // Convert back to Hz
        let hzPoints = melPoints.map { mel in
            700 * (pow(10, mel / 2595) - 1)
        }
        
        // Convert to FFT bin numbers
        let binPoints = hzPoints.map { hz in
            Int((Float(fftSize) + 1) * hz / sampleRate)
        }
        
        // Create filter bank
        var filterBank = [[Float]](repeating: [Float](repeating: 0, count: fftSize/2 + 1), 
                                  count: numFilters)
        
        for m in 0..<numFilters {
            let left = binPoints[m]
            let center = binPoints[m + 1]
            let right = binPoints[m + 2]
            
            for k in left..<center {
                if k < filterBank[m].count {
                    filterBank[m][k] = Float(k - left) / Float(center - left)
                }
            }
            
            for k in center..<right {
                if k < filterBank[m].count {
                    filterBank[m][k] = Float(right - k) / Float(right - center)
                }
            }
        }
        
        return filterBank
    }
    
    /**
     * Normalize mel-spectrogram
     */
    private func normalize(_ melSpectrogram: [[Float]]) -> [[Float]] {
        var normalized = melSpectrogram
        
        for i in 0..<normalized.count {
            let mean = normalized[i].reduce(0, +) / Float(normalized[i].count)
            let variance = normalized[i].map { pow($0 - mean, 2) }.reduce(0, +) / Float(normalized[i].count)
            let std = sqrt(variance)
            
            for j in 0..<normalized[i].count {
                normalized[i][j] = (normalized[i][j] - mean) / (std + 1e-10)
            }
        }
        
        return normalized
    }
    
    /**
     * Convert data to float samples
     */
    private func convertDataToFloat(_ data: Data) -> [Float] {
        let int16Array = data.withUnsafeBytes { buffer in
            Array(buffer.bindMemory(to: Int16.self))
        }
        
        return int16Array.map { Float($0) / 32768.0 }
    }
    
    /**
     * Process model output
     */
    private func processModelOutput(_ output: WhisperTurboModelOutput) -> TranscriptionResult {
        // Extract text from output
        let text = output.text ?? ""
        let language = output.language ?? "unknown"
        let confidence = output.confidence ?? 0.0
        
        return TranscriptionResult(
            text: text,
            language: language,
            timestamp: Date().timeIntervalSince1970,
            confidence: Float(confidence),
            isPartial: false
        )
    }
    
    /**
     * Warm up model for better initial performance
     */
    private func warmUpModel() async {
        let dummyAudio = [Float](repeating: 0, count: Int(sampleRate))
        await processAudioChunk(dummyAudio)
    }
    
    /**
     * Setup audio session
     */
    private func setupAudioSession() {
        let audioSession = AVAudioSession.sharedInstance()
        
        do {
            try audioSession.setCategory(.playAndRecord, options: [.defaultToSpeaker, .allowBluetooth])
            try audioSession.setActive(true)
            try audioSession.setPreferredSampleRate(sampleRate)
            try audioSession.setPreferredIOBufferDuration(0.005) // 5ms buffer
        } catch {
            print("Failed to setup audio session: \(error)")
        }
    }
    
    /**
     * Log performance metrics
     */
    private func logPerformance(inferenceTime: Double, audioLength: Int) {
        let audioLengthSeconds = Double(audioLength) / sampleRate
        let rtf = inferenceTime / audioLengthSeconds
        
        PerformanceMonitor.shared.log(
            tag: "WhisperTurbo",
            metrics: [
                "inference_time": inferenceTime,
                "audio_length": audioLengthSeconds,
                "rtf": rtf
            ]
        )
        
        print("Inference: \(inferenceTime)s, RTF: \(rtf)")
    }
}

// MARK: - Supporting Classes

/**
 * Voice Activity Detection
 */
class VADProcessor {
    private let energyThreshold: Float = 0.01
    
    func isSpeech(_ audio: [Float]) -> Bool {
        let energy = audio.map { $0 * $0 }.reduce(0, +) / Float(audio.count)
        return energy > energyThreshold
    }
}

/**
 * Circular audio buffer
 */
class CircularAudioBuffer {
    private var buffer: [Float]
    private var writePos = 0
    private var readPos = 0
    private var count = 0
    private let capacity: Int
    private let lock = NSLock()
    
    init(capacity: Int) {
        self.capacity = capacity
        self.buffer = [Float](repeating: 0, count: capacity)
    }
    
    func write(_ data: [Float]) {
        lock.lock()
        defer { lock.unlock() }
        
        for sample in data {
            buffer[writePos] = sample
            writePos = (writePos + 1) % capacity
            
            if count < capacity {
                count += 1
            } else {
                readPos = (readPos + 1) % capacity
            }
        }
    }
    
    func read(count requestedCount: Int) -> [Float] {
        lock.lock()
        defer { lock.unlock() }
        
        let actualCount = min(requestedCount, count)
        var result = [Float](repeating: 0, count: actualCount)
        
        for i in 0..<actualCount {
            result[i] = buffer[readPos]
            readPos = (readPos + 1) % capacity
            self.count -= 1
        }
        
        return result
    }
    
    var availableData: Int {
        lock.lock()
        defer { lock.unlock() }
        return count
    }
}

/**
 * Performance monitoring
 */
class PerformanceMonitor {
    static let shared = PerformanceMonitor()
    private var metrics: [String: [[String: Any]]] = [:]
    
    func log(tag: String, metrics: [String: Any]) {
        if self.metrics[tag] == nil {
            self.metrics[tag] = []
        }
        self.metrics[tag]?.append(metrics)
    }
    
    func getMetrics(tag: String) -> [[String: Any]] {
        return metrics[tag] ?? []
    }
}

/**
 * Error types
 */
enum WhisperError: Error {
    case modelNotFound
    case modelNotLoaded
    case initializationFailed(String)
    case inferenceFailed(String)
}

// MARK: - Model Protocol Placeholders

protocol WhisperTurboModel {
    static func load(contentsOf: URL, configuration: MLModelConfiguration) async throws -> WhisperTurboModel
    func prediction(input: WhisperTurboModelInput) async throws -> WhisperTurboModelOutput
}

struct WhisperTurboModelInput {
    let audioFeatures: MLMultiArray
}

struct WhisperTurboModelOutput {
    let text: String?
    let language: String?
    let confidence: Double?
}