import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { initSocket, disconnectSocket } from '../services/socket';
import { 
  BsMicFill, BsMicMuteFill, 
  BsCameraVideoFill, BsCameraVideoOffFill,
  BsDisplay, BsThreeDotsVertical,
  BsTelephoneFill, BsPeopleFill,
  BsChatDotsFill, BsXLg, BsSendFill,
  BsInfoCircle, BsGearFill, BsBarChartFill
} from 'react-icons/bs';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    // Public TURN servers for relay (fallback when direct connection fails)
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject'
    }
  ],
  iceCandidatePoolSize: 10
};

const MeetingRoom = () => {
  const { roomCode } = useParams();
  const navigate = useNavigate();
  const userName = localStorage.getItem('userName') || 'Guest';
  
  const [participants, setParticipants] = useState([]);
  const [peers, setPeers] = useState({});
  const [peerMediaStates, setPeerMediaStates] = useState({}); // Track audio/video state of peers
  const [mySocketId, setMySocketId] = useState(null); // Store our socket ID from server
  const [localStream, setLocalStream] = useState(null);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showParticipants, setShowParticipants] = useState(true);
  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [pinnedVideos, setPinnedVideos] = useState([]); // Change to array for multiple pins
  const [screenSharingUser, setScreenSharingUser] = useState(null); // socketId of user sharing screen
  const [showSettings, setShowSettings] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [connectionStats, setConnectionStats] = useState({});
  const [showDebug, setShowDebug] = useState(false); // Debug panel
  
  // Audio/Video device states
  const [audioDevices, setAudioDevices] = useState([]);
  const [videoDevices, setVideoDevices] = useState([]);
  const [audioOutputDevices, setAudioOutputDevices] = useState([]);
  const [selectedAudioInput, setSelectedAudioInput] = useState('');
  const [selectedVideoInput, setSelectedVideoInput] = useState('');
  const [selectedAudioOutput, setSelectedAudioOutput] = useState('');
  
  const chatMessagesEndRef = useRef();
  
  const localVideoRef = useRef();
  const peerConnections = useRef({});
  const socketRef = useRef(null);
  const localStreamRef = useRef(null); // Add ref for local stream
  const pendingIceCandidates = useRef({}); // Queue for ICE candidates

  // Enumerate media devices
  const enumerateDevices = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      
      const audioInputs = devices.filter(d => d.kind === 'audioinput');
      const videoInputs = devices.filter(d => d.kind === 'videoinput');
      const audioOutputs = devices.filter(d => d.kind === 'audiooutput');
      
      setAudioDevices(audioInputs);
      setVideoDevices(videoInputs);
      setAudioOutputDevices(audioOutputs);
      
      // Set default devices if not already set
      if (!selectedAudioInput && audioInputs.length > 0) {
        setSelectedAudioInput(audioInputs[0].deviceId);
      }
      if (!selectedVideoInput && videoInputs.length > 0) {
        setSelectedVideoInput(videoInputs[0].deviceId);
      }
      if (!selectedAudioOutput && audioOutputs.length > 0) {
        setSelectedAudioOutput(audioOutputs[0].deviceId);
      }
      
      console.log('Audio inputs:', audioInputs.length);
      console.log('Video inputs:', videoInputs.length);
      console.log('Audio outputs:', audioOutputs.length);
    } catch (error) {
      console.error('Error enumerating devices:', error);
    }
  };

  // Switch audio output device (speaker/headset)
  const switchAudioOutput = async (deviceId) => {
    try {
      // Set audio output for all remote video elements
      const videoElements = document.querySelectorAll('video');
      for (const video of videoElements) {
        if (typeof video.setSinkId === 'function') {
          await video.setSinkId(deviceId);
        }
      }
      
      setSelectedAudioOutput(deviceId);
      console.log('Switched to audio output:', deviceId);
    } catch (error) {
      console.error('Error switching audio output:', error);
    }
  };

  // Debug pinned videos state
  useEffect(() => {
    console.log('=== PINNED VIDEOS STATE ===');
    console.log('Pinned videos:', pinnedVideos);
    console.log('Available peers:', Object.keys(peers));
    console.log('Participants:', participants.map(p => ({ socketId: p.socketId, userName: p.userName })));
    console.log('========================');
  }, [pinnedVideos, peers, participants]);

  // Debug peers state changes
  useEffect(() => {
    console.log('🔄 PEERS STATE CHANGED!');
    console.log('  - Total peers:', Object.keys(peers).length);
    console.log('  - Peer socket IDs:', Object.keys(peers));
    Object.entries(peers).forEach(([socketId, stream]) => {
      console.log(`  - Peer ${socketId}:`, {
        streamId: stream?.id,
        active: stream?.active,
        videoTracks: stream?.getVideoTracks().length,
        audioTracks: stream?.getAudioTracks().length
      });
    });
  }, [peers]);

  // Generate consistent color for avatar based on name
  const getAvatarColor = (name) => {
    const colors = [
      '#1a73e8', // Blue
      '#ea4335', // Red
      '#34a853', // Green
      '#fbbc04', // Yellow
      '#ff6d00', // Orange
      '#9c27b0', // Purple
      '#00acc1', // Cyan
      '#e91e63', // Pink
    ];
    const index = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
    return colors[index];
  };

  // Cleanup stale peers when participants change
  useEffect(() => {
    if (participants.length === 0) return;
    
    const participantSocketIds = participants.map(p => p.socketId);
    const currentPeerIds = Object.keys(peers);
    
    currentPeerIds.forEach(peerId => {
      if (!participantSocketIds.includes(peerId)) {
        console.log('Removing stale peer from state:', peerId);
        setPeers(prev => {
          const newPeers = { ...prev };
          delete newPeers[peerId];
          return newPeers;
        });
        if (peerConnections.current[peerId]) {
          peerConnections.current[peerId].close();
          delete peerConnections.current[peerId];
        }
      }
    });
  }, [participants, peers]);

  // Debug audio/video state changes
  useEffect(() => {
    console.log('Audio enabled:', isAudioEnabled, 'Video enabled:', isVideoEnabled);
  }, [isAudioEnabled, isVideoEnabled]);

  // Auto-scroll chat to bottom when new message arrives
  useEffect(() => {
    if (chatMessagesEndRef.current) {
      chatMessagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages]);

  useEffect(() => {
    if (!userName || userName === 'Guest') {
      navigate('/');
      return;
    }

    const socket = initSocket();
    socketRef.current = socket;

    // Get local media first
    navigator.mediaDevices.getUserMedia({
      video: { 
        width: { ideal: 1280 }, 
        height: { ideal: 720 },
        facingMode: 'user'
      },
      audio: { 
        echoCancellation: true, 
        noiseSuppression: true,
        autoGainControl: true
      }
    })
    .then(stream => {
      console.log('Got local stream:', stream.id);
      console.log('Stream tracks:', stream.getTracks().map(t => ({ kind: t.kind, enabled: t.enabled, readyState: t.readyState })));
      setLocalStream(stream);
      localStreamRef.current = stream; // Store in ref too
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        // Ensure local video plays
        localVideoRef.current.play().catch(err => {
          console.error('Error playing local video:', err);
        });
      }
    })
    .catch(err => {
      console.error('Error accessing media devices:', err);
      console.log('⚠️ Continuing without camera/microphone');
      // Set video and audio to off
      setIsVideoEnabled(false);
      setIsAudioEnabled(false);
      // Don't block - continue without media
    })
    .finally(() => {
      // Join room regardless of media success/failure
      console.log('Joining room:', roomCode);
      const roomPassword = localStorage.getItem('roomPassword_' + roomCode) || '';
      socket.emit('join-room', { roomCode, userName, password: roomPassword });
    });

    socket.on('room-joined', async ({ participants: initialParticipants, socketId: mySocketId }) => {
      console.log('Room joined! My socketId:', mySocketId);
      console.log('Initial participants:', initialParticipants);
      setMySocketId(mySocketId);
      setParticipants(initialParticipants);
      
      // Create peer connections for existing participants (except yourself)
      for (const participant of initialParticipants) {
        if (participant.socketId !== mySocketId) {
          console.log('Creating connection to existing participant:', participant.socketId);
          // Small delay to ensure everything is ready
          await new Promise(resolve => setTimeout(resolve, 100));
          await createPeerConnection(participant.socketId, true);
        }
      }
    });

    socket.on('user-joined', async ({ socketId, userName: newUserName, participants: updatedParticipants }) => {
      console.log('🆕 USER JOINED EVENT:', { socketId, userName: newUserName, mySocketId });
      
      // Don't process if it's our own socket
      if (socketId === mySocketId) {
        console.log('Ignoring own socket in user-joined');
        return;
      }
      
      // Update participants list if provided
      if (updatedParticipants) {
        console.log('Updating participants from user-joined:', updatedParticipants);
        setParticipants(updatedParticipants);
      } else {
        // Add to existing participants if not provided
        setParticipants(prev => {
          // Check if already exists
          if (prev.some(p => p.socketId === socketId)) {
            console.log('User already in participants list');
            return prev;
          }
          console.log('Adding new user to participants');
          return [...prev, { socketId, userName: newUserName }];
        });
      }
      
      // Initialize media state for new user
      setPeerMediaStates(prev => ({
        ...prev,
        [socketId]: { isAudioEnabled: true, isVideoEnabled: true }
      }));
      
      // Create peer connection for new user
      console.log('Creating peer connection for new user:', socketId);
      await createPeerConnection(socketId, true);
    });

    socket.on('user-media-state-changed', ({ socketId, isAudioEnabled, isVideoEnabled }) => {
      console.log('User media state changed:', socketId, { isAudioEnabled, isVideoEnabled });
      setPeerMediaStates(prev => ({
        ...prev,
        [socketId]: { isAudioEnabled, isVideoEnabled }
      }));
    });

    socket.on('webrtc-offer', async ({ from, offer }) => {
      console.log('Received offer from:', from);
      await createPeerConnection(from, false);
      const pc = peerConnections.current[from];
      
      // Set remote description
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      console.log('✅ Remote description set for:', from);
      
      // Create and set answer
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      
      console.log('Sending answer to:', from);
      socket.emit('webrtc-answer', { to: from, answer });
      
      // Process pending ICE candidates AFTER answer is sent
      // Add delay to ensure peer connection is fully ready
      setTimeout(async () => {
        if (pendingIceCandidates.current[from]) {
          console.log(`Processing ${pendingIceCandidates.current[from].length} pending ICE candidates for:`, from);
          for (const candidate of pendingIceCandidates.current[from]) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
              console.log('✅ Added pending ICE candidate');
            } catch (error) {
              // Silently ignore "No such transceiver" errors
              if (!error.message.includes('No such transceiver')) {
                console.log('⚠️ Skipping invalid ICE candidate:', error.message);
              }
            }
          }
          delete pendingIceCandidates.current[from];
        }
      }, 200);
    });

    socket.on('webrtc-answer', async ({ from, answer }) => {
      console.log('Received answer from:', from);
      const pc = peerConnections.current[from];
      if (pc) {
        // Check if we're in the right state to receive an answer
        if (pc.signalingState !== 'have-local-offer') {
          console.log(`⚠️ Ignoring answer from ${from}, wrong state: ${pc.signalingState}`);
          return;
        }
        
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        console.log('✅ Remote description set for:', from);
        
        // Process pending ICE candidates AFTER remote description is set
        // Add delay to ensure connection is ready
        setTimeout(async () => {
          if (pendingIceCandidates.current[from]) {
            console.log(`Processing ${pendingIceCandidates.current[from].length} pending ICE candidates for:`, from);
            for (const candidate of pendingIceCandidates.current[from]) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
                console.log('✅ Added pending ICE candidate');
              } catch (error) {
                // Silently ignore "No such transceiver" errors
                if (!error.message.includes('No such transceiver')) {
                  console.log('⚠️ Skipping invalid ICE candidate:', error.message);
                }
              }
            }
            delete pendingIceCandidates.current[from];
          }
        }, 200);
      }
    });

    socket.on('webrtc-ice-candidate', async ({ from, candidate }) => {
      console.log('Received ICE candidate from:', from);
      const pc = peerConnections.current[from];
      if (pc) {
        if (pc.remoteDescription && pc.remoteDescription.type) {
          // Remote description is set, add candidate immediately
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
            console.log('✅ ICE candidate added for:', from);
          } catch (error) {
            // Silently ignore harmless ICE candidate errors
            const harmlessErrors = ['No such transceiver', 'Unknown ufrag'];
            const isHarmless = harmlessErrors.some(msg => error.message.includes(msg));
            if (!isHarmless) {
              console.error('Error adding ICE candidate:', error.message);
            }
          }
        } else {
          // Queue the candidate for later
          console.log('⏳ Queueing ICE candidate for:', from, '(remote description not ready)');
          if (!pendingIceCandidates.current[from]) {
            pendingIceCandidates.current[from] = [];
          }
          pendingIceCandidates.current[from].push(candidate);
        }
      }
    });

    socket.on('user-left', ({ socketId }) => {
      console.log('👋 USER LEFT EVENT:', socketId);
      
      // Update participants list - remove the user
      setParticipants(prev => {
        const filtered = prev.filter(p => p.socketId !== socketId);
        console.log('Participants after user left:', filtered.length);
        return filtered;
      });
      
      // Close and remove peer connection
      if (peerConnections.current[socketId]) {
        console.log('Closing peer connection for:', socketId);
        peerConnections.current[socketId].close();
        delete peerConnections.current[socketId];
      }
      
      // Cleanup pending ICE candidates
      if (pendingIceCandidates.current[socketId]) {
        delete pendingIceCandidates.current[socketId];
      }
      
      // Remove from peers state
      setPeers(prev => {
        const newPeers = { ...prev };
        delete newPeers[socketId];
        console.log('Peers after removal:', Object.keys(newPeers).length);
        return newPeers;
      });
      
      // Remove media state
      setPeerMediaStates(prev => {
        const newStates = { ...prev };
        delete newStates[socketId];
        return newStates;
      });
      
      // If the user who left was pinned, unpin
      if (pinnedVideos.includes(socketId)) {
        setPinnedVideos(prev => prev.filter(id => id !== socketId));
      }
      
      // If the user who left was screen sharing, clear that state
      if (screenSharingUser === socketId) {
        setScreenSharingUser(null);
      }
    });

    socket.on('participants-update', (updatedParticipants) => {
      console.log('📋 PARTICIPANTS UPDATE EVENT:', updatedParticipants.length, 'participants');
      console.log('Updated list:', updatedParticipants.map(p => ({ socketId: p.socketId, userName: p.userName })));
      
      setParticipants(updatedParticipants);
      
      // Cleanup peers that are no longer in participants list
      const participantSocketIds = updatedParticipants.map(p => p.socketId);
      const currentPeerIds = Object.keys(peerConnections.current);
      
      console.log('Current peer IDs:', currentPeerIds);
      console.log('Valid participant IDs:', participantSocketIds);
      
      currentPeerIds.forEach(peerId => {
        // If peer is not in participants list and not our own socket
        if (!participantSocketIds.includes(peerId) && peerId !== socket.id) {
          console.log('🧹 Cleaning up stale peer:', peerId);
          if (peerConnections.current[peerId]) {
            peerConnections.current[peerId].close();
            delete peerConnections.current[peerId];
          }
          setPeers(prev => {
            const newPeers = { ...prev };
            delete newPeers[peerId];
            return newPeers;
          });
          setPeerMediaStates(prev => {
            const newStates = { ...prev };
            delete newStates[peerId];
            return newStates;
          });
        }
      });
    });

    socket.on('meeting-ended', () => {
      alert('Meeting has been ended');
      handleLeaveRoom();
    });

    socket.on('error', ({ message }) => {
      alert(message);
      navigate('/');
    });

    socket.on('chat-message', ({ userName: senderName, message, timestamp }) => {
      setChatMessages(prev => [...prev, { userName: senderName, message, timestamp }]);
    });

    socket.on('screen-share-started', ({ socketId }) => {
      console.log('Screen share started by:', socketId);
      setScreenSharingUser(socketId);
      // Auto-pin the screen sharing user if not already pinned
      if (socketId === socket.id) {
        setPinnedVideos(prev => prev.includes('local') ? prev : [...prev, 'local']);
      } else {
        setPinnedVideos(prev => prev.includes(socketId) ? prev : [...prev, socketId]);
        // Find participant name
        const participant = participants.find(p => p.socketId === socketId);
        const name = participant?.userName || 'Someone';
        // Show notification (optional)
        console.log(`${name} is now presenting`);
      }
    });

    socket.on('screen-share-stopped', ({ socketId }) => {
      console.log('Screen share stopped by:', socketId);
      setScreenSharingUser(null);
      // Don't auto-unpin when screen share stops, let user decide
    });

    return () => {
      // Cleanup on unmount
      console.log('Cleaning up meeting room...');
      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach(track => {
          track.stop();
          console.log('Cleanup: Stopped track:', track.kind);
        });
      }
      Object.values(peerConnections.current).forEach(pc => pc.close());
      if (socketRef.current) {
        socketRef.current.emit('leave-room');
      }
      disconnectSocket();
    };
  }, [roomCode, userName, navigate]);

  const createPeerConnection = async (socketId, isInitiator) => {
    console.log('Creating peer connection with:', socketId, 'isInitiator:', isInitiator);
    
    const pc = new RTCPeerConnection(ICE_SERVERS);
    peerConnections.current[socketId] = pc;

    // Add local tracks if available
    const currentLocalStream = localStreamRef.current;
    if (currentLocalStream) {
      currentLocalStream.getTracks().forEach(track => {
        console.log('Adding local track:', track.kind, 'to peer:', socketId);
        pc.addTrack(track, currentLocalStream);
      });
    } else {
      console.warn('⚠️ No local stream available, creating connection without local tracks');
    }

    // Handle incoming tracks
    pc.ontrack = (event) => {
      console.log('🎥 ONTRACK EVENT TRIGGERED!');
      console.log('  - From socketId:', socketId);
      console.log('  - Track kind:', event.track.kind);
      console.log('  - Track ID:', event.track.id);
      console.log('  - Track enabled:', event.track.enabled);
      console.log('  - Track readyState:', event.track.readyState);
      console.log('  - Event streams:', event.streams);
      console.log('  - Event streams length:', event.streams?.length);
      
      if (event.streams && event.streams[0]) {
        const stream = event.streams[0];
        console.log('✅ Setting remote stream for:', socketId);
        console.log('  - Stream ID:', stream.id);
        console.log('  - Stream active:', stream.active);
        console.log('  - Video tracks:', stream.getVideoTracks().length);
        console.log('  - Audio tracks:', stream.getAudioTracks().length);
        console.log('  - All tracks:', stream.getTracks().map(t => ({ 
          kind: t.kind, 
          id: t.id,
          enabled: t.enabled, 
          readyState: t.readyState 
        })));
        
        setPeers(prev => {
          const updated = {
            ...prev,
            [socketId]: stream
          };
          console.log('📊 Updated peers state. Total peers:', Object.keys(updated).length);
          console.log('  - Peer IDs:', Object.keys(updated));
          return updated;
        });
      } else {
        console.error('❌ No streams in ontrack event for:', socketId);
        console.log('  - Event:', event);
      }
    };

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        console.log('Sending ICE candidate to:', socketId);
        socketRef.current.emit('webrtc-ice-candidate', {
          to: socketId,
          candidate: event.candidate
        });
      }
    };

    // Monitor connection state
    pc.oniceconnectionstatechange = () => {
      console.log('ICE connection state with', socketId, ':', pc.iceConnectionState);
      if (pc.iceConnectionState === 'failed') {
        console.error('ICE connection failed with:', socketId);
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('Connection state with', socketId, ':', pc.connectionState);
    };

    // Create offer if initiator
    if (isInitiator) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        console.log('Sending offer to:', socketId);
        socketRef.current.emit('webrtc-offer', { to: socketId, offer });
      } catch (err) {
        console.error('Error creating offer:', err);
      }
    }
  };

  const handleToggleAudio = () => {
    const stream = localStreamRef.current;
    if (stream) {
      const audioTrack = stream.getAudioTracks()[0];
      audioTrack.enabled = !audioTrack.enabled;
      setIsAudioEnabled(audioTrack.enabled);
      console.log('Audio toggled:', audioTrack.enabled);
      
      // Notify other participants
      if (socketRef.current) {
        socketRef.current.emit('media-state-changed', {
          roomCode,
          isAudioEnabled: audioTrack.enabled,
          isVideoEnabled
        });
      }
    }
  };

  const handleToggleVideo = () => {
    const stream = localStreamRef.current;
    if (stream) {
      const videoTrack = stream.getVideoTracks()[0];
      videoTrack.enabled = !videoTrack.enabled;
      setIsVideoEnabled(videoTrack.enabled);
      console.log('Video toggled:', videoTrack.enabled);
      
      // Notify other participants
      if (socketRef.current) {
        socketRef.current.emit('media-state-changed', {
          roomCode,
          isAudioEnabled,
          isVideoEnabled: videoTrack.enabled
        });
      }
    }
  };

  const handleScreenShare = async () => {
    const stream = localStreamRef.current;
    if (isScreenSharing) {
      if (stream) {
        const videoTrack = stream.getVideoTracks()[0];
        const cameraStream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 },
          audio: false
        });
        const newVideoTrack = cameraStream.getVideoTracks()[0];
        Object.values(peerConnections.current).forEach(pc => {
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender) sender.replaceTrack(newVideoTrack);
        });
        stream.removeTrack(videoTrack);
        stream.addTrack(newVideoTrack);
        videoTrack.stop();
        setIsScreenSharing(false);
        setScreenSharingUser(null);
        // Don't auto-unpin, let user decide
        socketRef.current.emit('screen-share-stopped', { roomCode, socketId: socketRef.current.id });
      }
    } else {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: 'always' },
          audio: false
        });
        const screenTrack = screenStream.getVideoTracks()[0];
        Object.values(peerConnections.current).forEach(pc => {
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender) sender.replaceTrack(screenTrack);
        });
        const oldVideoTrack = stream.getVideoTracks()[0];
        stream.removeTrack(oldVideoTrack);
        stream.addTrack(screenTrack);
        oldVideoTrack.stop();
        setIsScreenSharing(true);
        setScreenSharingUser(socketRef.current.id);
        // Auto-pin when starting screen share if not already pinned
        setPinnedVideos(prev => prev.includes('local') ? prev : [...prev, 'local']);
        socketRef.current.emit('screen-share-started', { roomCode, socketId: socketRef.current.id });
        screenTrack.onended = () => handleScreenShare();
      } catch (err) {
        console.error('Error sharing screen:', err);
      }
    }
  };

  const handleSendMessage = () => {
    if (chatInput.trim() && socketRef.current) {
      const message = {
        userName,
        message: chatInput,
        timestamp: new Date().toISOString()
      };
      socketRef.current.emit('chat-message', { roomCode, ...message });
      setChatMessages(prev => [...prev, message]);
      setChatInput('');
    }
  };



  const handleLeaveRoom = () => {
    // Stop all media tracks properly
    const stream = localStreamRef.current;
    if (stream) {
      stream.getTracks().forEach(track => {
        track.stop();
        console.log('Stopped track:', track.kind);
      });
      setLocalStream(null);
      localStreamRef.current = null;
    }
    
    // Close all peer connections
    Object.values(peerConnections.current).forEach(pc => {
      pc.close();
    });
    peerConnections.current = {};
    
    // Clear video element
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    
    // Emit leave event
    if (socketRef.current) {
      socketRef.current.emit('leave-room');
    }
    disconnectSocket();
    
    // Navigate away
    navigate('/');
  };

  return (
    <div style={styles.container}>
      <div style={styles.topBar}>
        <div style={styles.meetingInfo}>
          <span style={styles.meetingTime}>
            {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
          </span>
          <span style={styles.separator}>|</span>
          <span style={styles.roomCode}>{roomCode}</span>
        </div>
        <button style={styles.iconButton} title="Meeting details">
          <BsInfoCircle size={20} />
        </button>
      </div>

      <div style={styles.mainContent}>
        <div style={{
          ...styles.videoArea,
          marginRight: (showParticipants || showChat) ? '320px' : '0'
        }}>
          {pinnedVideos.length > 0 ? (
            <div style={styles.pinnedLayout}>
              {/* Left sidebar with unpinned videos */}
              <div style={styles.pinnedVideoSidebar}>
                {/* Show local video if not pinned */}
                {!pinnedVideos.includes('local') && (
                  <div style={styles.sidebarVideoTile} onClick={() => setPinnedVideos(prev => [...prev, 'local'])}>
                    <video ref={localVideoRef} autoPlay muted playsInline style={styles.video} />
                    {!isVideoEnabled && (
                      <div style={styles.videoOff}>
                        <div style={{...styles.avatarSmall, backgroundColor: getAvatarColor(userName)}}>
                          {userName.charAt(0).toUpperCase()}
                        </div>
                      </div>
                    )}
                    <div style={styles.nameTagSmall}>
                      {userName} (You)
                      {!isAudioEnabled && ' 🔇'}
                      {isScreenSharing && ' 🖥️'}
                    </div>
                  </div>
                )}
                {/* Show all remote videos that are not pinned */}
                {Object.entries(peers).map(([socketId, stream]) => {
                  if (pinnedVideos.includes(socketId)) return null;
                  const isValidParticipant = participants.some(p => p.socketId === socketId);
                  
                  console.log(`Rendering peer ${socketId}:`, { 
                    hasStream: !!stream, 
                    isValidParticipant,
                    streamId: stream?.id,
                    streamActive: stream?.active
                  });
                  
                  if (!isValidParticipant) {
                    console.log(`Skipping ${socketId} - not in participants list`);
                    return null;
                  }
                  
                  return (
                    <div key={socketId} style={styles.sidebarVideoTile} onClick={() => setPinnedVideos(prev => [...prev, socketId])}>
                      <RemoteVideo 
                        stream={stream} 
                        socketId={socketId}
                        participants={participants}
                        screenSharingUser={screenSharingUser}
                        mediaState={peerMediaStates[socketId]}
                        getAvatarColor={getAvatarColor}
                        isSmall={true}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Main pinned video area */}
              <div style={styles.pinnedVideoMain}>
                {/* Unpin All button */}
                <div style={{ position: 'absolute', top: '16px', right: '16px', zIndex: 100 }}>
                  <button 
                    style={{
                      backgroundColor: 'rgba(60,64,67,0.9)',
                      border: 'none',
                      color: '#fff',
                      padding: '8px 16px',
                      borderRadius: '8px',
                      fontSize: '14px',
                      fontWeight: '500',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                    onClick={() => setPinnedVideos([])}
                  >
                    ⬅️ Back to Grid
                  </button>
                </div>
                
                {/* Show all pinned videos in a grid */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: pinnedVideos.length === 1 ? '1fr' : 'repeat(auto-fit, minmax(400px, 1fr))',
                  gap: '12px',
                  width: '100%',
                  height: '100%',
                  padding: '16px'
                }}>
                  {pinnedVideos.includes('local') && (
                    <div style={styles.pinnedVideoItem}>
                      <video ref={localVideoRef} autoPlay muted playsInline style={styles.video} />
                      {!isVideoEnabled && (
                        <div style={styles.videoOff}>
                          <div style={{
                            ...styles.avatarLarge,
                            backgroundColor: getAvatarColor(userName)
                          }}>
                            {userName.charAt(0).toUpperCase()}
                          </div>
                          <div style={styles.userNameDisplay}>{userName}</div>
                        </div>
                      )}
                      <div style={styles.nameTag}>
                        {userName} (You)
                        {!isAudioEnabled && <BsMicMuteFill style={styles.mutedIcon} />}
                        {isScreenSharing && <span style={styles.screenShareBadge}>🖥️ Sharing</span>}
                      </div>
                      <button style={styles.unpinButton} onClick={() => setPinnedVideos(prev => prev.filter(id => id !== 'local'))}>
                        Unpin
                      </button>
                    </div>
                  )}
                  {pinnedVideos.filter(id => id !== 'local').map(socketId => (
                    <div key={socketId} style={styles.pinnedVideoItem}>
                      <RemoteVideo 
                        stream={peers[socketId]} 
                        socketId={socketId}
                        participants={participants}
                        screenSharingUser={screenSharingUser}
                        mediaState={peerMediaStates[socketId]}
                        getAvatarColor={getAvatarColor}
                        isPinned={true}
                        onUnpin={() => setPinnedVideos(prev => prev.filter(id => id !== socketId))}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div style={styles.videoGrid}>
              <div className="videoTile" style={styles.videoTile}>
                <video ref={localVideoRef} autoPlay muted playsInline style={styles.video} />
                {!isVideoEnabled && (
                  <div style={styles.videoOff}>
                    <div style={{
                      ...styles.avatarLarge,
                      backgroundColor: getAvatarColor(userName)
                    }}>
                      {userName.charAt(0).toUpperCase()}
                    </div>
                    <div style={styles.userNameDisplay}>{userName}</div>
                  </div>
                )}
                <div style={styles.nameTag}>
                  {userName} (You)
                  {!isAudioEnabled && <BsMicMuteFill style={styles.mutedIcon} />}
                  {isScreenSharing && <span style={styles.screenShareBadge}>🖥️ Sharing</span>}
                </div>
                <button className="pinButton" style={styles.pinButton} onClick={() => setPinnedVideos(prev => [...prev, 'local'])}>
                  📌 Pin
                </button>
              </div>
              {Object.entries(peers).map(([socketId, stream]) => {
                // Only render if this socketId is in participants list
                const isValidParticipant = participants.some(p => p.socketId === socketId);
                console.log('Rendering peer check - socketId:', socketId, 'isValid:', isValidParticipant, 'stream:', stream?.id);
                console.log('Participants list:', participants.map(p => ({ socketId: p.socketId, userName: p.userName })));
                if (!isValidParticipant) {
                  console.log('Skipping render for invalid peer:', socketId);
                  return null;
                }
                return (
                  <div key={socketId} className="videoTile" style={styles.videoTile}>
                    <RemoteVideo 
                      stream={stream} 
                      socketId={socketId}
                      participants={participants}
                      screenSharingUser={screenSharingUser}
                      mediaState={peerMediaStates[socketId]}
                      getAvatarColor={getAvatarColor}
                      onPin={() => setPinnedVideos(prev => [...prev, socketId])}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {(showParticipants || showChat) && (
          <div style={styles.rightSidebar}>
            <div style={styles.sidebarTabs}>
              <button
                style={{
                  ...styles.sidebarTab,
                  ...(showParticipants && !showChat ? styles.sidebarTabActive : {})
                }}
                onClick={() => { setShowParticipants(true); setShowChat(false); }}
              >
                <BsPeopleFill size={16} /> People ({participants.length})
              </button>
              <button
                style={{
                  ...styles.sidebarTab,
                  ...(showChat ? styles.sidebarTabActive : {})
                }}
                onClick={() => { setShowChat(true); setShowParticipants(false); }}
              >
                <BsChatDotsFill size={16} /> Chat
              </button>
              <button
                style={styles.closeButton}
                onClick={() => { setShowParticipants(false); setShowChat(false); }}
              >
                <BsXLg size={14} />
              </button>
            </div>

            {showParticipants && (
              <div style={styles.participantsPanel}>
                {participants.length === 0 ? (
                  <div style={{ padding: '20px', textAlign: 'center', color: '#5f6368' }}>
                    No participants yet
                  </div>
                ) : (
                  participants.map((participant, index) => (
                    <div key={index} style={styles.participantCard}>
                      <div style={styles.participantAvatar}>
                        {participant.userName?.charAt(0).toUpperCase() || 'U'}
                      </div>
                      <span style={styles.participantName}>
                        {participant.userName}
                        {participant.socketId === mySocketId && ' (You)'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {showChat && (
              <div style={styles.chatPanel}>
                <div style={styles.chatMessages}>
                  {chatMessages.length === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: '#5f6368' }}>
                      No messages yet. Start the conversation!
                    </div>
                  ) : (
                    <>
                      {chatMessages.map((msg, index) => (
                        <div key={index} style={styles.chatMessage}>
                          <div style={styles.chatMessageHeader}>
                            <span style={styles.chatSender}>{msg.userName}</span>
                            <span style={styles.chatTime}>
                              {new Date(msg.timestamp).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                          </div>
                          <div style={styles.chatMessageText}>{msg.message}</div>
                        </div>
                      ))}
                      <div ref={chatMessagesEndRef} />
                    </>
                  )}
                </div>
                <div style={styles.chatInput}>
                  <input
                    type="text"
                    placeholder="Send a message..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                    style={styles.chatInputField}
                  />
                  <button onClick={handleSendMessage} style={styles.chatSendButton}>
                    <BsSendFill size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div style={styles.controlBar}>
        <div style={styles.controlLeft}>
          <span style={styles.meetingCodeDisplay}>
            Meeting code: <strong>{roomCode}</strong>
          </span>
        </div>

        <div style={styles.controlCenter}>
          <button
            onClick={handleToggleAudio}
            style={{
              ...styles.controlButton,
              backgroundColor: isAudioEnabled ? '#3c4043' : '#ea4335'
            }}
            title={isAudioEnabled ? 'Turn off microphone' : 'Turn on microphone'}
          >
            {isAudioEnabled ? <BsMicFill size={20} /> : <BsMicMuteFill size={20} />}
          </button>
          <button
            onClick={handleToggleVideo}
            style={{
              ...styles.controlButton,
              backgroundColor: isVideoEnabled ? '#3c4043' : '#ea4335'
            }}
            title={isVideoEnabled ? 'Turn off camera' : 'Turn on camera'}
          >
            {isVideoEnabled ? <BsCameraVideoFill size={20} /> : <BsCameraVideoOffFill size={20} />}
          </button>
          <button
            onClick={handleScreenShare}
            style={{
              ...styles.controlButton,
              backgroundColor: isScreenSharing ? '#1a73e8' : '#3c4043'
            }}
            title={isScreenSharing ? 'Stop presenting' : 'Present now'}
          >
            <BsDisplay size={20} />
          </button>
          <div style={styles.moreOptionsContainer}>
            <button
              onClick={() => setShowMoreOptions(!showMoreOptions)}
              style={styles.controlButton}
              title="More options"
            >
              <BsThreeDotsVertical size={20} />
            </button>
            {showMoreOptions && (
              <div style={styles.moreOptionsMenu}>
                <button style={styles.menuItem} onClick={() => {
                  setShowSettings(true);
                  setShowMoreOptions(false);
                }}>
                  <BsGearFill size={16} /> Settings
                </button>
                <button style={styles.menuItem} onClick={() => {
                  setShowStats(true);
                  setShowMoreOptions(false);
                }}>
                  <BsBarChartFill size={16} /> Stats
                </button>
                <button style={styles.menuItem} onClick={() => {
                  setShowDebug(true);
                  setShowMoreOptions(false);
                }}>
                  🐛 Debug Info
                </button>
              </div>
            )}
          </div>
          <button onClick={handleLeaveRoom} style={styles.leaveButton} title="Leave call">
            <BsTelephoneFill size={20} />
          </button>
        </div>

        <div style={styles.controlRight}>
          <button
            onClick={() => { setShowParticipants(!showParticipants); setShowChat(false); }}
            style={{
              ...styles.iconButtonLarge,
              backgroundColor: showParticipants ? '#e8f0fe' : 'transparent',
              color: showParticipants ? '#1a73e8' : '#e8eaed'
            }}
            title="Show everyone"
          >
            <BsPeopleFill size={22} />
          </button>
          <button
            onClick={() => { setShowChat(!showChat); setShowParticipants(false); }}
            style={{
              ...styles.iconButtonLarge,
              backgroundColor: showChat ? '#e8f0fe' : 'transparent',
              color: showChat ? '#1a73e8' : '#e8eaed'
            }}
            title="Chat"
          >
            <BsChatDotsFill size={22} />
          </button>
        </div>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div style={styles.modalOverlay} onClick={() => setShowSettings(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>Settings</h2>
              <button style={styles.modalClose} onClick={() => setShowSettings(false)}>
                <BsXLg size={18} />
              </button>
            </div>
            <div style={styles.modalBody}>
              <h3 style={styles.settingSection}>Audio & Video</h3>
              
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Microphone:</span>
                <span style={styles.statValue}>{isAudioEnabled ? 'On' : 'Off'}</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Camera:</span>
                <span style={styles.statValue}>{isVideoEnabled ? 'On' : 'Off'}</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Screen Sharing:</span>
                <span style={styles.statValue}>{isScreenSharing ? 'Active' : 'Inactive'}</span>
              </div>

              <h3 style={{...styles.settingSection, marginTop: '24px'}}>About Background Effects</h3>
              <p style={styles.settingNote}>
                Background blur and replacement features require AI-powered segmentation (like MediaPipe or TensorFlow.js) 
                to separate people from backgrounds in real-time. This feature is not currently available as it requires:
              </p>
              <ul style={{fontSize: '13px', color: '#5f6368', lineHeight: '1.6', marginTop: '8px'}}>
                <li>Machine learning model for person segmentation</li>
                <li>Canvas processing for every video frame</li>
                <li>Significant computational overhead</li>
              </ul>
              <p style={{...styles.settingNote, marginTop: '12px'}}>
                For production implementation, consider using @mediapipe/selfie_segmentation, 
                @tensorflow/tfjs with BodyPix, or @tensorflow-models/body-segmentation.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Stats Modal */}
      {showStats && (
        <div style={styles.modalOverlay} onClick={() => setShowStats(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>Connection Stats</h2>
              <button style={styles.modalClose} onClick={() => setShowStats(false)}>
                <BsXLg size={18} />
              </button>
            </div>
            <div style={styles.modalBody}>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Participants:</span>
                <span style={styles.statValue}>{participants.length}</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Room Code:</span>
                <span style={styles.statValue}>{roomCode}</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Video Quality:</span>
                <span style={styles.statValue}>720p HD</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Connection:</span>
                <span style={styles.statValue}>WebRTC P2P</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Audio:</span>
                <span style={styles.statValue}>{isAudioEnabled ? 'Enabled' : 'Disabled'}</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Video:</span>
                <span style={styles.statValue}>{isVideoEnabled ? 'Enabled' : 'Disabled'}</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Screen Sharing:</span>
                <span style={styles.statValue}>{isScreenSharing ? 'Active' : 'Inactive'}</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Active Connections:</span>
                <span style={styles.statValue}>{Object.keys(peers).length}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Debug Modal */}
      {showDebug && (
        <div style={styles.modalOverlay} onClick={() => setShowDebug(false)}>
          <div style={{...styles.modalContent, maxWidth: '800px'}} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>🐛 Debug Info</h2>
              <button style={styles.modalClose} onClick={() => setShowDebug(false)}>
                <BsXLg size={18} />
              </button>
            </div>
            <div style={styles.modalBody}>
              <h3 style={styles.settingSection}>Connection State</h3>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>My Socket ID:</span>
                <span style={styles.statValue}>{mySocketId || 'Not set'}</span>
              </div>
              <div style={styles.statItem}>
                <span style={styles.statLabel}>Local Stream:</span>
                <span style={styles.statValue}>{localStream ? `Active (${localStream.id})` : 'None'}</span>
              </div>
              
              <h3 style={{...styles.settingSection, marginTop: '24px'}}>Participants ({participants.length})</h3>
              {participants.map((p, i) => (
                <div key={i} style={styles.statItem}>
                  <span style={styles.statLabel}>{p.userName}:</span>
                  <span style={styles.statValue}>{p.socketId}</span>
                </div>
              ))}
              
              <h3 style={{...styles.settingSection, marginTop: '24px'}}>Peers ({Object.keys(peers).length})</h3>
              {Object.entries(peers).map(([socketId, stream]) => (
                <div key={socketId} style={styles.statItem}>
                  <span style={styles.statLabel}>{socketId}:</span>
                  <span style={styles.statValue}>
                    {stream ? `Stream ${stream.id} (${stream.getTracks().length} tracks)` : 'No stream'}
                  </span>
                </div>
              ))}
              
              <h3 style={{...styles.settingSection, marginTop: '24px'}}>Peer Connections</h3>
              {Object.entries(peerConnections.current).map(([socketId, pc]) => (
                <div key={socketId} style={styles.statItem}>
                  <span style={styles.statLabel}>{socketId}:</span>
                  <span style={styles.statValue}>{pc.connectionState} / {pc.iceConnectionState}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const RemoteVideo = ({ stream, socketId, participants, onPin, onUnpin, isPinned, isSmall, screenSharingUser, mediaState, getAvatarColor }) => {
  const videoRef = useRef();
  const [participantName, setParticipantName] = useState('Participant');
  const [needsInteraction, setNeedsInteraction] = useState(false);
  const isScreenSharing = screenSharingUser === socketId;
  
  // Use mediaState from socket event (synced across clients)
  const isVideoEnabled = mediaState?.isVideoEnabled !== false;
  const isAudioEnabled = mediaState?.isAudioEnabled !== false;
  
  useEffect(() => {
    // Find participant name from participants list
    const participant = participants?.find(p => p.socketId === socketId);
    if (participant) {
      setParticipantName(participant.userName);
    }
  }, [participants, socketId]);
  
  useEffect(() => {
    console.log('RemoteVideo effect - socketId:', socketId, 'stream:', stream?.id, 'mediaState:', mediaState);
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      console.log('Set srcObject for:', socketId, 'isVideoEnabled:', isVideoEnabled);
      
      // Ensure audio is enabled
      videoRef.current.muted = false;
      videoRef.current.volume = 1.0;
      
      // Force play with proper error handling
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.then(() => {
          console.log('Video playing successfully for:', socketId);
          setNeedsInteraction(false);
        }).catch(err => {
          console.log('⚠️ Autoplay blocked for', socketId, '- will play on user interaction');
          setNeedsInteraction(true);
          // Add click listener to play on user interaction
          const handleClick = () => {
            if (videoRef.current) {
              videoRef.current.play().then(() => {
                console.log('✅ Video playing after user interaction');
                setNeedsInteraction(false);
              }).catch(e => console.log('Manual play failed:', e));
            }
          };
          videoRef.current.addEventListener('click', handleClick, { once: true });
        });
      }
    }
  }, [stream, socketId, isVideoEnabled, mediaState]);
  
  if (!stream) {
    return (
      <>
        <div style={styles.videoOff}>
          <div style={isSmall ? styles.avatarSmall : styles.avatarLarge}>?</div>
        </div>
        <div style={isSmall ? styles.nameTagSmall : styles.nameTag}>Connecting...</div>
      </>
    );
  }
  
  return (
    <>
      <video 
        ref={videoRef} 
        autoPlay 
        playsInline 
        muted={false}
        onClick={() => {
          // Allow user to manually play if autoplay was blocked
          if (videoRef.current && videoRef.current.paused) {
            videoRef.current.play().then(() => {
              setNeedsInteraction(false);
            }).catch(e => console.log('Manual play failed:', e));
          }
        }}
        style={{
          ...styles.video,
          display: isVideoEnabled ? 'block' : 'none',
          cursor: needsInteraction ? 'pointer' : 'default'
        }}
      />
      {needsInteraction && isVideoEnabled && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          backgroundColor: 'rgba(0, 0, 0, 0.7)',
          color: 'white',
          padding: '12px 24px',
          borderRadius: '8px',
          cursor: 'pointer',
          zIndex: 10,
          fontSize: '14px',
          fontWeight: '500'
        }} onClick={() => {
          if (videoRef.current) {
            videoRef.current.play().then(() => {
              setNeedsInteraction(false);
            }).catch(e => console.log('Manual play failed:', e));
          }
        }}>
          🔊 Click to enable audio
        </div>
      )}
      {!isVideoEnabled && (
        <div style={styles.videoOff}>
          <div style={{
            ...(isSmall ? styles.avatarSmall : styles.avatarLarge),
            backgroundColor: getAvatarColor ? getAvatarColor(participantName) : '#1a73e8'
          }}>
            {participantName.charAt(0).toUpperCase()}
          </div>
          {!isSmall && <div style={styles.userNameDisplay}>{participantName}</div>}
        </div>
      )}
      <div style={isSmall ? styles.nameTagSmall : styles.nameTag}>
        {participantName}
        {!isAudioEnabled && (isSmall ? ' 🔇' : <BsMicMuteFill style={styles.mutedIcon} />)}
        {isScreenSharing && (isSmall ? ' 🖥️' : <span style={styles.screenShareBadge}>🖥️ Sharing</span>)}
      </div>
      {!isSmall && !isPinned && onPin && (
        <button className="pinButton" style={styles.pinButton} onClick={onPin}>
          📌 Pin
        </button>
      )}
      {isPinned && onUnpin && (
        <button style={styles.unpinButton} onClick={onUnpin}>
          Unpin
        </button>
      )}
    </>
  );
};

const styles = {
  container: { display: 'flex', flexDirection: 'column', height: '100vh', backgroundColor: '#202124', fontFamily: 'Google Sans, Roboto, Arial, sans-serif', color: '#fff' },
  topBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', backgroundColor: '#202124' },
  meetingInfo: { display: 'flex', alignItems: 'center', gap: '12px', fontSize: '14px', color: '#e8eaed' },
  meetingTime: { fontWeight: '500' },
  separator: { color: '#5f6368' },
  roomCode: { color: '#9aa0a6' },
  iconButton: { background: 'none', border: 'none', color: '#e8eaed', fontSize: '20px', cursor: 'pointer', padding: '8px', borderRadius: '50%', transition: 'background-color 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  mainContent: { display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' },
  videoArea: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', transition: 'margin-right 0.3s ease' },
  videoGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', width: '100%', maxWidth: '1400px', margin: '0 auto' },
  pinnedLayout: { display: 'flex', flexDirection: 'row', width: '100%', height: '100%', gap: '12px' },
  pinnedVideoSidebar: { display: 'flex', flexDirection: 'column', gap: '12px', width: '180px', overflowY: 'auto', padding: '8px', backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: '8px', flexShrink: 0 },
  sidebarVideoTile: { position: 'relative', width: '100%', aspectRatio: '16/9', backgroundColor: '#000', borderRadius: '8px', overflow: 'hidden', cursor: 'pointer', transition: 'all 0.2s', border: '2px solid #3c4043', flexShrink: 0 },
  pinnedVideoMain: { position: 'relative', flex: 1, backgroundColor: '#000', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.3)' },
  pinnedVideoItem: { position: 'relative', backgroundColor: '#000', borderRadius: '8px', overflow: 'hidden', minHeight: '200px' },
  smallVideoTile: { position: 'relative', minWidth: '200px', width: '200px', height: '130px', backgroundColor: '#000', borderRadius: '8px', overflow: 'hidden', cursor: 'pointer', transition: 'transform 0.2s', border: '2px solid #3c4043', flexShrink: 0 },
  videoTile: { position: 'relative', backgroundColor: 'transparent', borderRadius: '12px', overflow: 'hidden', aspectRatio: '16/9', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' },
  video: { width: '100%', height: '100%', objectFit: 'cover', position: 'relative', zIndex: 2 },
  videoOff: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: '#1f1f1f', zIndex: 3 },
  avatarLarge: { width: '120px', height: '120px', borderRadius: '50%', backgroundColor: '#1a73e8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '48px', fontWeight: '600', color: '#fff', marginBottom: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.3)' },
  avatarSmall: { width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#1a73e8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: '500', color: '#fff' },
  userNameDisplay: { fontSize: '18px', fontWeight: '500', color: '#e8eaed', marginTop: '8px', textAlign: 'center', maxWidth: '80%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  nameTag: { position: 'absolute', bottom: '12px', left: '12px', backgroundColor: 'rgba(0,0,0,0.7)', padding: '6px 12px', borderRadius: '8px', fontSize: '14px', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '6px' },
  nameTagSmall: { position: 'absolute', bottom: '8px', left: '8px', backgroundColor: 'rgba(0,0,0,0.7)', padding: '4px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '500' },
  mutedIcon: { fontSize: '14px' },
  screenShareBadge: { marginLeft: '4px', padding: '2px 6px', backgroundColor: '#1a73e8', borderRadius: '4px', fontSize: '12px', fontWeight: '500' },
  pinButton: { position: 'absolute', top: '12px', right: '12px', backgroundColor: 'rgba(0,0,0,0.7)', border: 'none', color: '#fff', padding: '6px 12px', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', opacity: 1, transition: 'all 0.2s', zIndex: 10 },
  unpinButton: { position: 'absolute', top: '12px', right: '12px', backgroundColor: 'rgba(234,67,53,0.9)', border: 'none', color: '#fff', padding: '8px 16px', borderRadius: '8px', fontSize: '14px', fontWeight: '500', cursor: 'pointer', transition: 'background-color 0.2s', zIndex: 10 },
  rightSidebar: { position: 'fixed', right: 0, top: '48px', width: '320px', height: 'calc(100vh - 120px)', backgroundColor: '#fff', color: '#202124', display: 'flex', flexDirection: 'column', boxShadow: '-2px 0 8px rgba(0,0,0,0.1)', zIndex: 10 },
  sidebarTabs: { display: 'flex', borderBottom: '1px solid #e0e0e0', padding: '0 16px', position: 'relative' },
  sidebarTab: { flex: 1, padding: '16px 8px', background: 'none', border: 'none', fontSize: '14px', fontWeight: '500', color: '#5f6368', cursor: 'pointer', borderBottom: '3px solid transparent', transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' },
  sidebarTabActive: { color: '#1a73e8', borderBottomColor: '#1a73e8' },
  closeButton: { position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', fontSize: '16px', color: '#5f6368', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  participantsPanel: { flex: 1, overflowY: 'auto', padding: '16px' },
  participantCard: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: '8px', marginBottom: '8px', transition: 'background-color 0.2s' },
  participantAvatar: { width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#1a73e8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', fontWeight: '500', color: '#fff', flexShrink: 0 },
  participantName: { fontSize: '14px', fontWeight: '500', color: '#202124' },
  chatPanel: { flex: 1, display: 'flex', flexDirection: 'column' },
  chatMessages: { flex: 1, overflowY: 'auto', padding: '16px', maxHeight: 'calc(100vh - 250px)' },
  chatMessage: { marginBottom: '16px' },
  chatMessageHeader: { display: 'flex', justifyContent: 'space-between', marginBottom: '4px' },
  chatSender: { fontSize: '13px', fontWeight: '500', color: '#202124' },
  chatTime: { fontSize: '12px', color: '#5f6368' },
  chatMessageText: { fontSize: '14px', color: '#3c4043', wordWrap: 'break-word' },
  chatInput: { display: 'flex', padding: '16px', borderTop: '1px solid #e0e0e0', gap: '8px' },
  chatInputField: { flex: 1, padding: '10px 12px', border: '1px solid #dadce0', borderRadius: '24px', fontSize: '14px', outline: 'none', transition: 'border-color 0.2s' },
  chatSendButton: { width: '40px', height: '40px', borderRadius: '50%', border: 'none', backgroundColor: '#1a73e8', color: '#fff', fontSize: '16px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background-color 0.2s' },
  controlBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', backgroundColor: '#202124', borderTop: '1px solid #3c4043' },
  controlLeft: { flex: 1 },
  meetingCodeDisplay: { fontSize: '13px', color: '#9aa0a6' },
  controlCenter: { display: 'flex', gap: '12px', alignItems: 'center' },
  controlButton: { width: '48px', height: '48px', borderRadius: '50%', border: 'none', backgroundColor: '#3c4043', color: '#fff', fontSize: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s', position: 'relative' },
  leaveButton: { width: '48px', height: '48px', borderRadius: '50%', border: 'none', backgroundColor: '#ea4335', color: '#fff', fontSize: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s', transform: 'rotate(135deg)' },
  moreOptionsContainer: { position: 'relative' },
  moreOptionsMenu: { position: 'absolute', bottom: '60px', left: '50%', transform: 'translateX(-50%)', backgroundColor: '#fff', borderRadius: '8px', boxShadow: '0 2px 10px rgba(0,0,0,0.2)', padding: '8px 0', minWidth: '200px', zIndex: 100 },
  menuItem: { width: '100%', padding: '12px 16px', border: 'none', background: 'none', textAlign: 'left', fontSize: '14px', color: '#202124', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px', transition: 'background-color 0.2s' },
  controlRight: { flex: 1, display: 'flex', justifyContent: 'flex-end', gap: '8px' },
  iconButtonLarge: { width: '48px', height: '48px', borderRadius: '50%', border: 'none', backgroundColor: 'transparent', fontSize: '22px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' },
  modalOverlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modalContent: { backgroundColor: '#fff', borderRadius: '12px', width: '90%', maxWidth: '600px', maxHeight: '80vh', overflow: 'auto', boxShadow: '0 4px 20px rgba(0,0,0,0.3)' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderBottom: '1px solid #e0e0e0' },
  modalTitle: { fontSize: '20px', fontWeight: '500', color: '#202124', margin: 0 },
  modalClose: { background: 'none', border: 'none', fontSize: '20px', color: '#5f6368', cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', transition: 'background-color 0.2s' },
  modalBody: { padding: '24px' },
  settingSection: { fontSize: '16px', fontWeight: '500', color: '#202124', marginBottom: '16px', marginTop: 0 },
  backgroundGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '12px', marginBottom: '16px' },
  backgroundOption: { cursor: 'pointer', borderRadius: '8px', overflow: 'hidden', transition: 'all 0.2s' },
  backgroundPreview: { height: '80px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f3f4', color: '#5f6368', fontSize: '14px', fontWeight: '500' },
  backgroundLabel: { display: 'block', padding: '8px', textAlign: 'center', fontSize: '13px', color: '#202124', backgroundColor: '#fff' },
  loadingBox: { padding: '32px', textAlign: 'center', backgroundColor: '#f8f9fa', borderRadius: '8px', marginBottom: '16px' },
  spinner: { width: '40px', height: '40px', margin: '0 auto 16px', border: '4px solid #f3f3f3', borderTop: '4px solid #1a73e8', borderRadius: '50%', animation: 'spin 1s linear infinite' },
  errorBox: { padding: '16px', backgroundColor: '#fef7f7', border: '1px solid #f5c6cb', borderRadius: '8px', marginBottom: '16px', color: '#721c24' },
  infoBox: { padding: '16px', backgroundColor: '#e8f5e9', border: '1px solid #c8e6c9', borderRadius: '8px', marginBottom: '16px' },
  settingNote: { fontSize: '12px', color: '#5f6368', lineHeight: '1.5', margin: 0, padding: '12px', backgroundColor: '#f8f9fa', borderRadius: '8px' },
  statItem: { display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid #f1f3f4' },
  statLabel: { fontSize: '14px', color: '#5f6368', fontWeight: '500' },
  statValue: { fontSize: '14px', color: '#202124', fontWeight: '500' }
};

// Add hover effects
const styleSheet = document.createElement('style');
styleSheet.textContent = `
  .videoTile {
    position: relative;
  }
  .videoTile .pinButton {
    opacity: 0.8;
  }
  .videoTile:hover .pinButton {
    opacity: 1 !important;
    background-color: rgba(26,115,232,0.9) !important;
  }
  .smallVideoTile:hover {
    transform: scale(1.05);
    border-color: #1a73e8 !important;
  }
  .sidebarVideoTile:hover {
    transform: scale(1.02);
    border-color: #1a73e8 !important;
  }
  .pinnedVideoSidebar::-webkit-scrollbar {
    width: 6px;
  }
  .pinnedVideoSidebar::-webkit-scrollbar-track {
    background: rgba(0,0,0,0.2);
    border-radius: 3px;
  }
  .pinnedVideoSidebar::-webkit-scrollbar-thumb {
    background: rgba(255,255,255,0.3);
    border-radius: 3px;
  }
  .pinnedVideoSidebar::-webkit-scrollbar-thumb:hover {
    background: rgba(255,255,255,0.5);
  }
  .unpinButton:hover {
    background-color: rgba(234,67,53,1) !important;
  }
  .pinButton:hover {
    background-color: rgba(26,115,232,0.9) !important;
  }
  .participantCard:hover {
    background-color: #f1f3f4 !important;
  }
  .menuItem:hover {
    background-color: #f1f3f4 !important;
  }
  .iconButton:hover {
    background-color: rgba(255,255,255,0.1) !important;
  }
  .controlButton:hover {
    background-color: #5f6368 !important;
  }
  .leaveButton:hover {
    background-color: #c5221f !important;
  }
  .chatSendButton:hover {
    background-color: #1765cc !important;
  }
  .iconButtonLarge:hover {
    background-color: rgba(255,255,255,0.1) !important;
  }
  .modalClose:hover {
    background-color: #f1f3f4 !important;
  }
  .backgroundOption:hover {
    transform: scale(1.05);
  }
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  .chatMessages::-webkit-scrollbar {
    width: 8px;
  }
  .chatMessages::-webkit-scrollbar-track {
    background: #f1f3f4;
    border-radius: 4px;
  }
  .chatMessages::-webkit-scrollbar-thumb {
    background: #dadce0;
    border-radius: 4px;
  }
  .chatMessages::-webkit-scrollbar-thumb:hover {
    background: #bdc1c6;
  }
`;
if (!document.getElementById('meeting-styles')) {
  styleSheet.id = 'meeting-styles';
  document.head.appendChild(styleSheet);
}

export default MeetingRoom;
