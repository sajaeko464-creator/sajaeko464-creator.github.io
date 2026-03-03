import { useEffect, useRef } from 'react';

const VideoPlayer = ({ stream, name, isMuted = false, isLocal = false }) => {
  const videoRef = useRef();

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div style={styles.container}>
      <video
        ref={videoRef}
        autoPlay
        muted={isMuted}
        playsInline
        style={styles.video}
      />
      <div style={styles.label}>
        {name} {isLocal && '(You)'}
      </div>
      {!stream && (
        <div style={styles.placeholder}>
          <div style={styles.avatar}>
            {name?.charAt(0).toUpperCase()}
          </div>
        </div>
      )}
    </div>
  );
};

const styles = {
  container: {
    position: 'relative',
    backgroundColor: '#000',
    borderRadius: '8px',
    overflow: 'hidden',
    aspectRatio: '16/9',
    minHeight: '200px'
  },
  video: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  label: {
    position: 'absolute',
    bottom: '10px',
    left: '10px',
    backgroundColor: 'rgba(0,0,0,0.7)',
    color: 'white',
    padding: '0.5rem 1rem',
    borderRadius: '4px',
    fontSize: '0.9rem'
  },
  placeholder: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2d2d2d'
  },
  avatar: {
    width: '80px',
    height: '80px',
    borderRadius: '50%',
    backgroundColor: '#007bff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '2rem',
    color: 'white',
    fontWeight: 'bold'
  }
};

export default VideoPlayer;
