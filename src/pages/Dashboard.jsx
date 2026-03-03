import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { meetingAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { initSocket } from '../services/socket';

const Dashboard = () => {
  const [roomCode, setRoomCode] = useState('');
  const [meetings, setMeetings] = useState([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { user, logout, token } = useAuth();

  useEffect(() => {
    initSocket(token);
    loadMeetingHistory();
  }, [token]);

  const loadMeetingHistory = async () => {
    try {
      const response = await meetingAPI.getHistory();
      setMeetings(response.data.meetings);
    } catch (err) {
      console.error('Failed to load meeting history:', err);
    }
  };

  const handleCreateMeeting = async () => {
    try {
      const response = await meetingAPI.create();
      const newRoomCode = response.data.meeting.room_code;
      navigate(`/room/${newRoomCode}`);
    } catch (err) {
      setError('Failed to create meeting');
    }
  };

  const handleJoinMeeting = async () => {
    if (!roomCode.trim()) {
      setError('Please enter a room code');
      return;
    }
    
    try {
      await meetingAPI.join(roomCode);
      navigate(`/room/${roomCode}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to join meeting');
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h1>Meeting Dashboard</h1>
        <div>
          <span>Welcome, {user?.name}</span>
          <button onClick={logout} style={styles.logoutBtn}>Logout</button>
        </div>
      </div>

      {error && <div style={styles.error}>{error}</div>}

      <div style={styles.actions}>
        <div style={styles.card}>
          <h3>Create New Meeting</h3>
          <button onClick={handleCreateMeeting} style={styles.button}>
            Create Meeting Room
          </button>
        </div>

        <div style={styles.card}>
          <h3>Join Meeting</h3>
          <input
            type="text"
            placeholder="Enter room code"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            style={styles.input}
          />
          <button onClick={handleJoinMeeting} style={styles.button}>
            Join Meeting
          </button>
        </div>
      </div>

      <div style={styles.history}>
        <h3>Meeting History</h3>
        {meetings.length === 0 ? (
          <p>No meeting history yet</p>
        ) : (
          <table style={styles.table}>
            <thead>
              <tr>
                <th>Room Code</th>
                <th>Host</th>
                <th>Status</th>
                <th>Start Time</th>
                <th>Participants</th>
              </tr>
            </thead>
            <tbody>
              {meetings.map((meeting) => (
                <tr key={meeting.id}>
                  <td>{meeting.room_code}</td>
                  <td>{meeting.host_name}</td>
                  <td>{meeting.status}</td>
                  <td>{new Date(meeting.start_time).toLocaleString()}</td>
                  <td>{meeting.total_participants}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

const styles = {
  container: {
    padding: '2rem',
    maxWidth: '1200px',
    margin: '0 auto'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '2rem'
  },
  logoutBtn: {
    marginLeft: '1rem',
    padding: '0.5rem 1rem',
    backgroundColor: '#dc3545',
    color: 'white',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer'
  },
  actions: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
    gap: '2rem',
    marginBottom: '2rem'
  },
  card: {
    backgroundColor: 'white',
    padding: '2rem',
    borderRadius: '8px',
    boxShadow: '0 2px 10px rgba(0,0,0,0.1)'
  },
  input: {
    width: '100%',
    padding: '0.75rem',
    border: '1px solid #ddd',
    borderRadius: '4px',
    marginBottom: '1rem',
    fontSize: '1rem'
  },
  button: {
    width: '100%',
    padding: '0.75rem',
    backgroundColor: '#007bff',
    color: 'white',
    border: 'none',
    borderRadius: '4px',
    fontSize: '1rem',
    cursor: 'pointer'
  },
  error: {
    padding: '1rem',
    backgroundColor: '#f8d7da',
    color: '#721c24',
    borderRadius: '4px',
    marginBottom: '1rem'
  },
  history: {
    backgroundColor: 'white',
    padding: '2rem',
    borderRadius: '8px',
    boxShadow: '0 2px 10px rgba(0,0,0,0.1)'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    marginTop: '1rem'
  }
};

export default Dashboard;
