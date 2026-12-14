import { Server } from 'socket.io';
import cookie from 'cookie';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { setIO } from './io.js';
import { User } from '../modules/users/user.model.js';
import { Professional } from '../modules/professionals/professional.model.js';
import { VideoVerification } from '../modules/videoVerification/videoVerification.model.js';

export function initSockets(httpServer) {
  const allowedOrigins = new Set([
    env.clientUrl,
    ...(env.nodeEnv !== 'production' ? ['http://localhost:5173', 'http://localhost:5174'] : []),
  ]);
  const io = new Server(httpServer, {
    cors: { origin: (origin, cb) => cb(null, !origin || allowedOrigins.has(origin)), credentials: true },
  });
  setIO(io);

  // Same JWT cookie as the REST API
  io.use(async (socket, next) => {
    try {
      const token = cookie.parse(socket.handshake.headers.cookie || '').token || socket.handshake.auth?.token;
      const payload = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(payload.id);
      if (!user || user.status !== 'active') throw new Error('inactive');
      if (user.sessionTokenId && payload.sid !== user.sessionTokenId) throw new Error('session_replaced');
      socket.data.user = user;
      next();
    } catch { next(new Error('Unauthorized')); }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user._id}`);

    // WebRTC signalling for live video verification: only the assigned admin and the professional may join
    socket.on('vv:join', async (sessionId, ack) => {
      try {
        const s = await VideoVerification.findById(sessionId);
        if (!s || s.status !== 'LIVE') throw new Error('The session is not live');
        let ok = user.role === 'admin';
        if (!ok && user.role === 'district_manager') {
          const pro = await Professional.findById(s.professionalId).select('city');
          ok = Boolean(
            user.managedDistrict &&
            pro?.city &&
            String(pro.city).trim().toLowerCase() === String(user.managedDistrict).trim().toLowerCase()
          );
        }
        if (!ok && user.role === 'professional') {
          const pro = await Professional.findOne({ userId: user._id });
          ok = !!pro && String(pro._id) === String(s.professionalId);
        }
        if (!ok) throw new Error('You cannot join this session');
        const room = `vv:${s._id}`;
        if (socket.data.room && socket.data.room !== room) {
          socket.leave(socket.data.room);
          socket.to(socket.data.room).emit('vv:left');
        }
        let peers = await io.in(room).fetchSockets();
        for (const p of peers) {
          if (p.id !== socket.id && String(p.data.user?._id) === String(user._id)) {
            p.leave(room);
            p.data.room = null;
          }
        }
        peers = await io.in(room).fetchSockets();
        if (peers.length >= 2 && !peers.some((p) => p.id === socket.id)) throw new Error('The room is full');
        socket.join(room);
        socket.data.room = room;
        if (peers.some((p) => p.id !== socket.id)) {
          peers.filter((p) => p.id !== socket.id).forEach((p) => p.emit('vv:ready'));
        }
        ack?.({ ok: true });
      } catch (e) { ack?.({ ok: false, message: e.message }); }
    });
    socket.on('vv:leave', () => {
      if (socket.data.room) {
        const room = socket.data.room;
        socket.data.room = null;
        socket.leave(room);
        socket.to(room).emit('vv:left');
      }
    });
    socket.on('vv:signal', (data) => { if (socket.data.room) socket.to(socket.data.room).emit('vv:signal', data); });
    socket.on('vv:media', (data) => { if (socket.data.room) socket.to(socket.data.room).emit('vv:media', data); });
    socket.on('disconnect', () => { if (socket.data.room) socket.to(socket.data.room).emit('vv:left'); });
  });
  return io;
}
