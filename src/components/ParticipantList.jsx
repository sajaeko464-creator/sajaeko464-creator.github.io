const ParticipantList = ({ participants, hostId, currentUserId }) => {
  return (
    <div style={styles.container}>
      <h3 style={styles.title}>
        Participants ({participants.length})
      </h3>
      <ul style={styles.list}>
        {participants.map((participant) => (
          <li key={participant.id} style={styles.item}>
            <div style={styles.avatar}>
              {participant.name.charAt(0).toUpperCase()}
            </div>
            <div style={styles.info}>
              <div style={styles.name}>
                {participant.name}
                {participant.user_id === currentUserId && ' (You)'}
              </div>
              {participant.user_id === hostId && (
                <span style={styles.badge}>Host</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

const styles = {
  container: {
    height: '100%',
    display: 'flex',
    flexDirection: 'column'
  },
  title: {
    fontSize: '1.2rem',
    marginBottom: '1rem',
    paddingBottom: '1rem',
    borderBottom: '1px solid #444'
  },
  list: {
    listStyle: 'none',
    padding: 0,
    margin: 0,
    flex: 1,
    overflowY: 'auto'
  },
  item: {
    display: 'flex',
    alignItems: 'center',
    padding: '0.75rem',
    borderBottom: '1px solid #444',
    gap: '0.75rem'
  },
  avatar: {
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    backgroundColor: '#007bff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '1rem',
    color: 'white',
    fontWeight: 'bold',
    flexShrink: 0
  },
  info: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '0.25rem'
  },
  name: {
    fontSize: '0.9rem',
    fontWeight: '500'
  },
  badge: {
    display: 'inline-block',
    padding: '0.2rem 0.5rem',
    backgroundColor: '#ffc107',
    color: '#000',
    borderRadius: '4px',
    fontSize: '0.75rem',
    fontWeight: 'bold'
  }
};

export default ParticipantList;
