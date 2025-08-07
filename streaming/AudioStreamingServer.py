"""
Audio Streaming Server for PC/TV audio capture and transmission
Captures system audio and streams to mobile devices via WebSocket
"""

import asyncio
import websockets
import pyaudio
import numpy as np
import json
import struct
import time
from typing import Optional, Set, Dict, Any
from dataclasses import dataclass
from enum import Enum
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class AudioFormat(Enum):
    """Supported audio formats for streaming"""
    PCM_16 = "pcm16"
    PCM_32 = "pcm32"
    FLOAT_32 = "float32"


@dataclass
class StreamConfig:
    """Audio stream configuration"""
    sample_rate: int = 16000
    channels: int = 1
    chunk_size: int = 1024
    format: AudioFormat = AudioFormat.PCM_16
    device_index: Optional[int] = None


class AudioStreamingServer:
    """
    Real-time audio streaming server with adaptive bitrate and latency optimization
    """
    
    def __init__(self, host: str = '0.0.0.0', port: int = 8765):
        self.host = host
        self.port = port
        self.config = StreamConfig()
        self.audio = pyaudio.PyAudio()
        self.clients: Set[websockets.WebSocketServerProtocol] = set()
        self.stream: Optional[pyaudio.Stream] = None
        self.is_streaming = False
        self.metrics = StreamMetrics()
        
    async def start(self):
        """Start the WebSocket server"""
        logger.info(f"Starting audio streaming server on {self.host}:{self.port}")
        
        async with websockets.serve(
            self.handle_client,
            self.host,
            self.port,
            ping_interval=20,
            ping_timeout=10,
            max_size=10**6,
            compression=None  # Disable compression for low latency
        ):
            await asyncio.Future()  # Run forever
    
    async def handle_client(self, websocket, path):
        """Handle new client connections"""
        client_id = f"{websocket.remote_address[0]}:{websocket.remote_address[1]}"
        logger.info(f"New client connected: {client_id}")
        
        # Send initial configuration
        await self.send_config(websocket)
        
        # Register client
        self.clients.add(websocket)
        
        try:
            # Start streaming if this is the first client
            if len(self.clients) == 1:
                await self.start_audio_stream()
            
            # Handle client messages
            async for message in websocket:
                await self.handle_client_message(websocket, message)
                
        except websockets.exceptions.ConnectionClosed:
            logger.info(f"Client disconnected: {client_id}")
        finally:
            # Unregister client
            self.clients.discard(websocket)
            
            # Stop streaming if no clients
            if len(self.clients) == 0:
                await self.stop_audio_stream()
    
    async def handle_client_message(self, websocket, message):
        """Process client control messages"""
        try:
            data = json.loads(message)
            command = data.get('command')
            
            if command == 'configure':
                await self.update_config(data.get('config', {}))
            elif command == 'get_devices':
                await self.send_device_list(websocket)
            elif command == 'set_device':
                await self.set_audio_device(data.get('device_index'))
            elif command == 'get_metrics':
                await self.send_metrics(websocket)
                
        except json.JSONDecodeError:
            logger.error(f"Invalid message format: {message}")
    
    async def start_audio_stream(self):
        """Start capturing and streaming audio"""
        if self.is_streaming:
            return
        
        logger.info("Starting audio capture")
        self.is_streaming = True
        
        # Configure PyAudio stream
        format_map = {
            AudioFormat.PCM_16: pyaudio.paInt16,
            AudioFormat.PCM_32: pyaudio.paInt32,
            AudioFormat.FLOAT_32: pyaudio.paFloat32
        }
        
        self.stream = self.audio.open(
            format=format_map[self.config.format],
            channels=self.config.channels,
            rate=self.config.sample_rate,
            input=True,
            input_device_index=self.config.device_index,
            frames_per_buffer=self.config.chunk_size,
            stream_callback=None
        )
        
        # Start streaming task
        asyncio.create_task(self.audio_streaming_loop())
    
    async def audio_streaming_loop(self):
        """Main audio streaming loop"""
        chunk_duration = self.config.chunk_size / self.config.sample_rate
        
        while self.is_streaming and self.clients:
            try:
                # Read audio chunk
                audio_data = self.stream.read(
                    self.config.chunk_size,
                    exception_on_overflow=False
                )
                
                # Process audio data
                processed_data = self.process_audio(audio_data)
                
                # Create packet with metadata
                packet = self.create_audio_packet(processed_data)
                
                # Broadcast to all clients
                await self.broadcast_audio(packet)
                
                # Update metrics
                self.metrics.update(len(audio_data))
                
                # Adaptive sleep for consistent timing
                await asyncio.sleep(max(0, chunk_duration - 0.001))
                
            except Exception as e:
                logger.error(f"Error in streaming loop: {e}")
                await asyncio.sleep(0.1)
    
    def process_audio(self, audio_data: bytes) -> bytes:
        """Process audio data (normalization, filtering, etc.)"""
        # Convert to numpy array
        if self.config.format == AudioFormat.PCM_16:
            audio_array = np.frombuffer(audio_data, dtype=np.int16)
        elif self.config.format == AudioFormat.PCM_32:
            audio_array = np.frombuffer(audio_data, dtype=np.int32)
        else:
            audio_array = np.frombuffer(audio_data, dtype=np.float32)
        
        # Apply simple high-pass filter to remove DC offset
        audio_array = audio_array - np.mean(audio_array)
        
        # Normalize if needed
        max_val = np.max(np.abs(audio_array))
        if max_val > 0:
            if self.config.format == AudioFormat.PCM_16:
                scale = 32767 / max_val if max_val > 32767 else 1.0
            elif self.config.format == AudioFormat.PCM_32:
                scale = 2147483647 / max_val if max_val > 2147483647 else 1.0
            else:
                scale = 1.0 / max_val if max_val > 1.0 else 1.0
            
            audio_array = (audio_array * scale).astype(audio_array.dtype)
        
        return audio_array.tobytes()
    
    def create_audio_packet(self, audio_data: bytes) -> bytes:
        """Create audio packet with header and metadata"""
        timestamp = int(time.time() * 1000)  # Milliseconds
        sequence = self.metrics.packet_count
        
        # Create header (12 bytes)
        # Format: [timestamp(8), sequence(4)]
        header = struct.pack('!QI', timestamp, sequence)
        
        # Combine header and audio data
        return header + audio_data
    
    async def broadcast_audio(self, packet: bytes):
        """Broadcast audio packet to all connected clients"""
        if not self.clients:
            return
        
        # Send to all clients concurrently
        disconnected = set()
        
        async def send_to_client(client):
            try:
                await client.send(packet)
            except websockets.exceptions.ConnectionClosed:
                disconnected.add(client)
        
        await asyncio.gather(
            *[send_to_client(client) for client in self.clients],
            return_exceptions=True
        )
        
        # Remove disconnected clients
        self.clients -= disconnected
    
    async def stop_audio_stream(self):
        """Stop audio streaming"""
        if not self.is_streaming:
            return
        
        logger.info("Stopping audio capture")
        self.is_streaming = False
        
        if self.stream:
            self.stream.stop_stream()
            self.stream.close()
            self.stream = None
    
    async def send_config(self, websocket):
        """Send current configuration to client"""
        config_msg = {
            'type': 'config',
            'config': {
                'sample_rate': self.config.sample_rate,
                'channels': self.config.channels,
                'chunk_size': self.config.chunk_size,
                'format': self.config.format.value
            }
        }
        await websocket.send(json.dumps(config_msg))
    
    async def send_device_list(self, websocket):
        """Send available audio devices to client"""
        devices = []
        for i in range(self.audio.get_device_count()):
            info = self.audio.get_device_info_by_index(i)
            if info['maxInputChannels'] > 0:
                devices.append({
                    'index': i,
                    'name': info['name'],
                    'channels': info['maxInputChannels'],
                    'sample_rate': int(info['defaultSampleRate'])
                })
        
        device_msg = {
            'type': 'devices',
            'devices': devices
        }
        await websocket.send(json.dumps(device_msg))
    
    async def set_audio_device(self, device_index: int):
        """Change audio input device"""
        self.config.device_index = device_index
        
        if self.is_streaming:
            await self.stop_audio_stream()
            await self.start_audio_stream()
    
    async def update_config(self, new_config: Dict[str, Any]):
        """Update streaming configuration"""
        if 'sample_rate' in new_config:
            self.config.sample_rate = new_config['sample_rate']
        if 'channels' in new_config:
            self.config.channels = new_config['channels']
        if 'chunk_size' in new_config:
            self.config.chunk_size = new_config['chunk_size']
        if 'format' in new_config:
            self.config.format = AudioFormat(new_config['format'])
        
        # Restart stream if active
        if self.is_streaming:
            await self.stop_audio_stream()
            await self.start_audio_stream()
        
        # Notify all clients of config change
        for client in self.clients:
            await self.send_config(client)
    
    async def send_metrics(self, websocket):
        """Send performance metrics to client"""
        metrics_msg = {
            'type': 'metrics',
            'metrics': self.metrics.get_summary()
        }
        await websocket.send(json.dumps(metrics_msg))
    
    def cleanup(self):
        """Clean up resources"""
        if self.stream:
            self.stream.stop_stream()
            self.stream.close()
        self.audio.terminate()


class StreamMetrics:
    """Track streaming performance metrics"""
    
    def __init__(self):
        self.start_time = time.time()
        self.bytes_sent = 0
        self.packet_count = 0
        self.last_update = time.time()
        self.bitrate_history = []
    
    def update(self, bytes_sent: int):
        """Update metrics with new data"""
        self.bytes_sent += bytes_sent
        self.packet_count += 1
        
        # Calculate bitrate
        current_time = time.time()
        time_diff = current_time - self.last_update
        
        if time_diff > 0:
            bitrate = (bytes_sent * 8) / time_diff  # bits per second
            self.bitrate_history.append(bitrate)
            
            # Keep only last 100 samples
            if len(self.bitrate_history) > 100:
                self.bitrate_history.pop(0)
        
        self.last_update = current_time
    
    def get_summary(self) -> Dict[str, Any]:
        """Get metrics summary"""
        uptime = time.time() - self.start_time
        avg_bitrate = sum(self.bitrate_history) / len(self.bitrate_history) if self.bitrate_history else 0
        
        return {
            'uptime_seconds': uptime,
            'total_bytes': self.bytes_sent,
            'packet_count': self.packet_count,
            'average_bitrate_bps': avg_bitrate,
            'current_bitrate_bps': self.bitrate_history[-1] if self.bitrate_history else 0
        }


async def main():
    """Main entry point"""
    server = AudioStreamingServer()
    
    try:
        await server.start()
    except KeyboardInterrupt:
        logger.info("Server shutting down")
    finally:
        server.cleanup()


if __name__ == "__main__":
    asyncio.run(main())