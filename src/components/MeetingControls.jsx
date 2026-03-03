const MeetingControls = ({ 
  isAudioEnabled, 
  isVideoEnabled, 
  onToggleAudio, 
  onToggleVideo, 
  onLeave,
  onEndMeeting,
  isHost 
}) => {
  return (
    <div style={styles.container}>
      <button 
        onClick={onToggleAudio}
        style={{
          ...styles.button,
          backgroundColor: isAudioEnabled ? '#28a745' : '#dc3545'
        }}
        title={isAudioEnabled ? 'Mute Audio' : 'Unmute Audio'}
      >
        {isAudioEnabled ? '🎤' : '🔇'}
        <span style={styles.buttonText}>
          {isAudioEnabled ? 'Mute' : 'Unmute'}
        </span>
      </button>

      <button 
        onClick={onToggleVideo}
        style={{
          ...styles.button,
          backgroundColor: isVideoEnabled ? '#28a745' : '#dc3545'
        }}
        title={isVideoEnabled ? 'Stop Video' : 'Start Video'}
      >
        {isVideoEnabled ? '📹' : '📷'}
        <span style={styles.buttonText}>
          {isVideoEnabled ? 'Stop Video' : 'Start Video'}
        </span>
      </button>

      <button 
        onClick={onLeave}
        style={{...styles.button, backgroundColor: '#ffc107'}}
        title="Leave Meeting"
      >
        🚪
        <span style={styles.buttonText}>Leave</span>
      </button>

      {isHost && (
        <button 
          onClick={onEndMeeting}
          style={{...styles.button, backgroundColor: '#dc3545'}}
          title="End Meeting for All"
        >
          ⏹️
          <span style={styles.buttonText}>End Meeting</span>
        </button>
      )}
    </div>
  );
};

const styles = {
  container: {
    display: 'flex',
    gap: '1rem',
    alignItems: 'center'
  },
  button: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.75rem 1.5rem',
    border: 'none',
    borderRadius: '8px',
    color: 'white',
    cursor: 'pointer',
    fontSize: '1rem',
    fontWeight: '500',
    transition: 'all 0.2s',
    boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
  },
  buttonText: {
    fontSize: '0.9rem'
  }
};

export default MeetingControls;
