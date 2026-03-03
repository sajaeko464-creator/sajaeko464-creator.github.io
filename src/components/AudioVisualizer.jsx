import { useEffect, useRef, useState } from 'react';

const AudioVisualizer = ({ stream, isAudioEnabled, isSmall = false }) => {
  const [audioLevel, setAudioLevel] = useState(0);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);

  useEffect(() => {
    if (!stream || !isAudioEnabled) {
      setAudioLevel(0);
      return;
    }

    try {
      // Create audio context and analyser
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const analyser = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);
      
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);
      
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        if (!analyserRef.current) return;
        
        analyserRef.current.getByteFrequencyData(dataArray);
        
        // Calculate average volume
        const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
        const normalized = Math.min(average / 128, 1); // Normalize to 0-1
        
        setAudioLevel(normalized);
        animationFrameRef.current = requestAnimationFrame(updateLevel);
      };

      updateLevel();

      return () => {
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
        if (audioContextRef.current) {
          audioContextRef.current.close();
        }
      };
    } catch (error) {
      console.error('Error setting up audio visualizer:', error);
    }
  }, [stream, isAudioEnabled]);

  const barCount = isSmall ? 3 : 5;
  const barWidth = isSmall ? 2 : 3;
  const barGap = isSmall ? 2 : 3;
  const maxHeight = isSmall ? 12 : 16;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'flex-end',
      gap: `${barGap}px`,
      height: `${maxHeight}px`,
      marginLeft: '6px'
    }}>
      {Array.from({ length: barCount }).map((_, i) => {
        // Each bar has slightly different height based on audio level
        const barHeight = isAudioEnabled 
          ? Math.max(2, audioLevel * maxHeight * (0.6 + Math.random() * 0.4))
          : 2;
        
        return (
          <div
            key={i}
            style={{
              width: `${barWidth}px`,
              height: `${barHeight}px`,
              backgroundColor: isAudioEnabled 
                ? (audioLevel > 0.1 ? '#34a853' : '#5f6368') // Green when speaking, gray when silent
                : '#9aa0a6', // Light gray when muted
              borderRadius: '2px',
              transition: 'height 0.1s ease-out, background-color 0.2s ease'
            }}
          />
        );
      })}
    </div>
  );
};

export default AudioVisualizer;
