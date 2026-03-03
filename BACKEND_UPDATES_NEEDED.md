# Backend Updates Required

## Socket Events to Add

Tambahkan event handlers berikut di backend server (file socket handler):

### 1. Handle Media State Changes

```javascript
socket.on('media-state-changed', ({ roomCode, isAudioEnabled, isVideoEnabled }) => {
  console.log('Media state changed:', socket.id, { isAudioEnabled, isVideoEnabled });
  
  // Broadcast to all other participants in the room
  socket.to(roomCode).emit('user-media-state-changed', {
    socketId: socket.id,
    isAudioEnabled,
    isVideoEnabled
  });
});
```

### 2. Update Join Room Event

Ketika user join, kirim juga initial media state mereka:

```javascript
socket.on('join-room', ({ roomCode, userName, password }) => {
  // ... existing join logic ...
  
  // After joining, broadcast with initial media state
  socket.to(roomCode).emit('user-joined', {
    socketId: socket.id,
    userName,
    participants: Array.from(room.participants.values()),
    // Initial state: both audio and video enabled
    isAudioEnabled: true,
    isVideoEnabled: true
  });
});
```

## Summary

Frontend sudah diupdate untuk:
- ✅ Mengirim event `media-state-changed` ketika user toggle audio/video
- ✅ Menerima event `user-media-state-changed` dari peserta lain
- ✅ Menampilkan avatar dengan inisial ketika video dimatikan
- ✅ Menampilkan ikon mute (🔇) ketika audio dibisukan
- ✅ Menyimpan state media dari setiap peer

Backend perlu:
- ⚠️ Menambahkan handler untuk `media-state-changed`
- ⚠️ Broadcast state ke peserta lain via `user-media-state-changed`
