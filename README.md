# Whisper-Turbo Real-time Voice Streaming System

## Project Overview
Real-time voice streaming recognition and subtitle generation system using Sherpa-ONNX's Whisper-Turbo model for mobile platforms (Android/iOS).

## Core Technologies
- **Sherpa-ONNX**: High-performance speech recognition framework
- **Whisper-Turbo (quantized int8)**: Optimized ASR model for mobile devices
- **NNAPI**: Hardware acceleration for Android
- **CoreML**: Hardware acceleration for iOS
- **VAD (Voice Activity Detection)**: For efficient audio processing
- **WebRTC/Wi-Fi Streaming**: Real-time audio transmission

## System Architecture

### 1. Audio Streaming Pipeline
```
TV/PC Audio Source → PCM/WiFi Stream → Mobile Device → Audio Buffer
                                              ↓
                                     VAD Processing
                                              ↓
                                     Whisper-Turbo ASR
                                              ↓
                                     Text Output/Translation
                                              ↓
                                     Subtitle Display
```

### 2. Key Components
- **Audio Receiver**: Wi-Fi based real-time audio streaming
- **Audio Processor**: VAD and audio chunking
- **ASR Engine**: Sherpa-ONNX with Whisper-Turbo
- **Translation Module**: Real-time language translation
- **UI Renderer**: Subtitle display system

## Performance Requirements
- **Inference Time**: < 1 second
- **Supported Languages**: Korean, English
- **Target Devices**: 
  - Android: Samsung S23 or higher
  - iOS: iPhone 14 or higher
- **Streaming Latency**: < 500ms

## Project Structure
```
whisper-turbo-streaming/
├── android/                    # Android implementation
├── ios/                        # iOS implementation
├── shared/                     # Shared core logic
├── models/                     # Whisper-Turbo ONNX models
├── streaming/                  # Audio streaming components
└── docs/                       # Documentation
```