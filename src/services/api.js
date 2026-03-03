import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data)
};

export const meetingAPI = {
  create: () => api.post('/meetings/create'),
  join: (roomCode) => api.post('/meetings/join', { roomCode }),
  end: (meetingId) => api.put(`/meetings/${meetingId}/end`),
  getHistory: () => api.get('/meetings/history')
};

export default api;
