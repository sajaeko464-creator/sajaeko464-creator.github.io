import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const Home = () => {
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [password, setPassword] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const navigate = useNavigate();

  const handleCreateMeeting = () => {
    if (!name.trim()) {
      alert('Please enter your name');
      return;
    }
    const newRoomCode = Math.random().toString(36).substring(2, 10).toUpperCase();
    localStorage.setItem('userName', name);
    localStorage.setItem('roomPassword_' + newRoomCode, createPassword); // Save password for this room
    navigate(`/room/${newRoomCode}`);
  };

  const handleJoinMeeting = () => {
    if (!name.trim()) {
      alert('Please enter your name');
      return;
    }
    if (!roomCode.trim()) {
      alert('Please enter room code');
      return;
    }
    localStorage.setItem('userName', name);
    localStorage.setItem('roomPassword_' + roomCode, password); // Save password for verification
    navigate(`/room/${roomCode.toUpperCase()}`);
  };

  return (
    <div style={styles.container}>
      <div style={styles.content}>
        {/* Logo & Title */}
        <div style={styles.header}>
          <img 
            src="/logo.png" 
            alt="CUK-PRODEV Logo" 
            style={styles.logo}
            onError={(e) => {
              // Fallback: tampilkan text jika gambar tidak ada
              e.target.style.display = 'none';
              const fallback = document.createElement('h1');
              fallback.textContent = 'CUK-PRODEV';
              fallback.style.cssText = 'font-size: 48px; font-weight: 700; color: #000; margin: 0 0 16px 0; text-shadow: 3px 3px 0px #c4b5fd;';
              e.target.parentElement.insertBefore(fallback, e.target);
            }}
          />
          <p style={styles.subtitle}>Video calls and meetings for everyone</p>
        </div>

        {/* Main Card */}
        <div style={styles.card}>
          <div style={styles.cardContent}>
            <h2 style={styles.cardTitle}>Get started</h2>
            
            <div style={styles.inputGroup}>
              <input
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={styles.input}
                onKeyDown={(e) => e.key === 'Enter' && handleCreateMeeting()}
              />
            </div>

            <div style={styles.inputGroup}>
              <input
                type="password"
                placeholder="Room password (optional)"
                value={createPassword}
                onChange={(e) => setCreatePassword(e.target.value)}
                style={styles.input}
                onKeyDown={(e) => e.key === 'Enter' && handleCreateMeeting()}
              />
              <small style={styles.helpText}>Leave empty for no password</small>
            </div>

            <button 
              onClick={handleCreateMeeting}
              style={styles.primaryButton}
              className="primary-btn"
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" style={{marginRight: '8px'}}>
                <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z"/>
                <path d="M15 7v2a4 4 0 01-4 4H9.828l-1.766 1.767c.28.149.599.233.938.233h2l3 3v-3h2a2 2 0 002-2V9a2 2 0 00-2-2h-1z"/>
              </svg>
              New meeting
            </button>

            <div style={styles.divider}>
              <span style={styles.dividerLine}></span>
              <span style={styles.dividerText}>or</span>
              <span style={styles.dividerLine}></span>
            </div>

            <div style={styles.inputGroup}>
              <input
                type="text"
                placeholder="Enter a code"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                style={styles.input}
                onKeyDown={(e) => e.key === 'Enter' && handleJoinMeeting()}
              />
            </div>

            <div style={styles.inputGroup}>
              <input
                type="password"
                placeholder="Room password (if required)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={styles.input}
                onKeyDown={(e) => e.key === 'Enter' && handleJoinMeeting()}
              />
            </div>

            <button 
              onClick={handleJoinMeeting}
              style={styles.secondaryButton}
              className="secondary-btn"
            >
              Join
            </button>
          </div>
        </div>

        {/* Footer */}
        <div style={styles.footer}>
          <p style={styles.footerText}>
            Secure, reliable video calling powered by CUK-Prodev
          </p>
        </div>
      </div>
    </div>
  );
};

const styles = {
  container: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: '100vh',
    backgroundColor: '#fff',
    fontFamily: 'Google Sans, Roboto, Arial, sans-serif',
    padding: '20px'
  },
  content: {
    width: '100%',
    maxWidth: '450px'
  },
  header: {
    textAlign: 'center',
    marginBottom: '48px'
  },
  logo: {
    maxWidth: '400px',
    width: '100%',
    height: 'auto',
    marginBottom: '24px',
    display: 'block'
  },
  title: {
    fontSize: '32px',
    fontWeight: '400',
    color: '#202124',
    margin: '0 0 8px 0',
    letterSpacing: '-0.5px',
    display: 'none'
  },
  subtitle: {
    fontSize: '16px',
    color: '#5f6368',
    margin: 0,
    fontWeight: '400'
  },
  card: {
    backgroundColor: '#fff',
    border: '1px solid #dadce0',
    borderRadius: '8px',
    padding: '48px 40px 36px',
    boxShadow: '0 1px 2px 0 rgba(60,64,67,0.3), 0 1px 3px 1px rgba(60,64,67,0.15)'
  },
  cardContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: '20px'
  },
  cardTitle: {
    fontSize: '24px',
    fontWeight: '400',
    color: '#202124',
    margin: '0 0 8px 0'
  },
  inputGroup: {
    marginBottom: '4px'
  },
  helpText: {
    fontSize: '12px',
    color: '#5f6368',
    marginTop: '4px',
    display: 'block'
  },
  input: {
    width: '100%',
    padding: '13px 15px',
    fontSize: '16px',
    border: '1px solid #dadce0',
    borderRadius: '4px',
    outline: 'none',
    transition: 'border-color 0.2s',
    fontFamily: 'inherit',
    color: '#202124',
    backgroundColor: '#fff',
    boxSizing: 'border-box'
  },
  primaryButton: {
    width: '100%',
    padding: '12px 24px',
    fontSize: '14px',
    fontWeight: '500',
    color: '#fff',
    backgroundColor: '#1a73e8',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    transition: 'background-color 0.2s, box-shadow 0.2s',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'inherit',
    letterSpacing: '0.25px'
  },
  secondaryButton: {
    width: '100%',
    padding: '12px 24px',
    fontSize: '14px',
    fontWeight: '500',
    color: '#1a73e8',
    backgroundColor: '#fff',
    border: '1px solid #dadce0',
    borderRadius: '4px',
    cursor: 'pointer',
    transition: 'background-color 0.2s, border-color 0.2s',
    fontFamily: 'inherit',
    letterSpacing: '0.25px'
  },
  divider: {
    display: 'flex',
    alignItems: 'center',
    margin: '8px 0'
  },
  dividerLine: {
    flex: 1,
    height: '1px',
    backgroundColor: '#dadce0'
  },
  dividerText: {
    padding: '0 16px',
    fontSize: '14px',
    color: '#5f6368',
    fontWeight: '400'
  },
  footer: {
    textAlign: 'center',
    marginTop: '32px'
  },
  footerText: {
    fontSize: '14px',
    color: '#5f6368',
    margin: 0
  }
};

// Add CSS for hover and focus effects
const styleSheet = document.createElement('style');
styleSheet.textContent = `
  input:focus {
    border-color: #1a73e8 !important;
  }
  
  input:hover {
    border-color: #bdc1c6 !important;
  }
  
  .primary-btn:hover {
    background-color: #1765cc !important;
    box-shadow: 0 1px 2px 0 rgba(60,64,67,0.3), 0 1px 3px 1px rgba(60,64,67,0.15) !important;
  }
  
  .primary-btn:active {
    background-color: #1557b0 !important;
  }
  
  .secondary-btn:hover {
    background-color: #f8f9fa !important;
    border-color: #bdc1c6 !important;
  }
  
  .secondary-btn:active {
    background-color: #f1f3f4 !important;
  }
`;

if (!document.getElementById('home-styles')) {
  styleSheet.id = 'home-styles';
  document.head.appendChild(styleSheet);
}

export default Home;
