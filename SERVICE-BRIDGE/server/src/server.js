import http from 'http';
import mongoose from 'mongoose';
import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { initSockets } from './sockets/index.js';
import { startBookingReminderScheduler } from './modules/bookings/bookingReminders.js';
import { startRequestEscalationScheduler } from './modules/serviceRequests/requestEscalation.js';

try {
  await connectDB();
  const server = http.createServer(app);
  initSockets(server);
  const stopReminders = startBookingReminderScheduler();
  const stopEscalations = startRequestEscalationScheduler();
  server.listen(env.port, () => console.log(`API running on http://localhost:${env.port}`));

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down gracefully...`);
    stopReminders?.();
    stopEscalations?.();
    server.close(async () => {
      await mongoose.disconnect().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
} catch (err) {
  console.error('Failed to start server:', err.message);
  process.exit(1);
}
