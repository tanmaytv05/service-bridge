import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { io as ioClient } from '../../client/node_modules/socket.io-client/build/esm/index.js';
import app from '../src/app.js';
import { initSockets } from '../src/sockets/index.js';
import { env } from '../src/config/env.js';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/modules/users/user.model.js';
import { Professional } from '../src/modules/professionals/professional.model.js';
import { ServiceRequest } from '../src/modules/serviceRequests/serviceRequest.model.js';
import { Quotation } from '../src/modules/quotations/quotation.model.js';
import { Booking } from '../src/modules/bookings/booking.model.js';
import { OTPVerification } from '../src/modules/otp/otp.model.js';
import { SupportTicket } from '../src/modules/support/support.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';
import { VideoVerification } from '../src/modules/videoVerification/videoVerification.model.js';
import { AuditLog } from '../src/modules/admin/auditLog.model.js';
import { splitAmount } from '../src/modules/payments/payments.service.js';

let server;
let ioServer;
let baseUrl;
let wsUrl;
const createdEmails = [];
const createdRequestIds = [];
const createdBookingIds = [];
const createdVideoIds = [];

const req = async (method, path, body, token) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data };
};

before(async () => {
  await connectDB();
  server = http.createServer(app);
  ioServer = initSockets(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api`;
  wsUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (createdVideoIds.length > 0) {
    await AuditLog.deleteMany({ targetId: { $in: createdVideoIds } });
    await VideoVerification.deleteMany({ _id: { $in: createdVideoIds } });
  }
  if (createdBookingIds.length > 0) {
    await OTPVerification.deleteMany({ bookingId: { $in: createdBookingIds } });
    await Booking.deleteMany({ _id: { $in: createdBookingIds } });
  }
  if (createdRequestIds.length > 0) {
    await Quotation.deleteMany({ requestId: { $in: createdRequestIds } });
    await ServiceRequest.deleteMany({ _id: { $in: createdRequestIds } });
  }
  if (createdEmails.length > 0) {
    const users = await User.find({ email: { $in: createdEmails } }).select('_id');
    const uids = users.map((u) => u._id);
    await Professional.deleteMany({ userId: { $in: uids } });
    await SupportTicket.deleteMany({ userId: { $in: uids } });
    await Notification.deleteMany({ userId: { $in: uids } });
    await User.deleteMany({ _id: { $in: uids } });
  }
  ioServer?.close();
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
});

describe('ServiceBridge Core API & RBAC', () => {
  it('returns 200 on GET /api/health', async () => {
    const res = await req('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.data?.status, 'ok');
  });

  it('rejects unauthenticated protected endpoints with 401', async () => {
    const res1 = await req('GET', '/admin/professionals');
    const res2 = await req('GET', '/categories');
    assert.equal(res1.status, 401);
    assert.equal(res2.status, 401);
  });

  it('rejects expired JWT tokens with 401', async () => {
    const expired = jwt.sign({ id: '000000000000000000000000', sid: 'expired' }, env.jwtSecret, { expiresIn: -10 });
    const res = await req('GET', '/auth/me', null, expired);
    assert.equal(res.status, 401);
  });

  it('enforces single-device session, portal isolation, and RBAC for Customer & Professional', async () => {
    const suffix = Date.now();
    const custEmail = `test_cust_${suffix}@example.com`;
    const proEmail = `test_pro_${suffix}@example.com`;
    createdEmails.push(custEmail, proEmail);

    const regC = await req('POST', '/auth/register', {
      name: 'Test Customer',
      email: custEmail,
      phone: `9${String(suffix).slice(-9)}`,
      password: 'Password123',
      role: 'customer',
      city: 'Shivamogga',
      acceptedTerms: true,
    });
    assert.equal(regC.status, 201);
    const firstToken = regC.data?.data?.token;
    assert.ok(firstToken);

    // Cross-portal rejection
    const wrongPortal = await req('POST', '/auth/login', {
      email: custEmail,
      password: 'Password123',
      portal: 'professional',
    });
    assert.equal(wrongPortal.status, 403);

    // Second login invalidates first token
    const loginStep1 = await req('POST', '/auth/login', {
      email: custEmail,
      password: 'Password123',
      portal: 'customer',
    });
    assert.equal(loginStep1.status, 200);
    const otp = loginStep1.data?.data?.devOtp;
    assert.ok(otp);

    const loginStep2 = await req('POST', '/auth/login/email-otp/verify', {
      email: custEmail,
      otp,
      portal: 'customer',
    });
    assert.equal(loginStep2.status, 200);
    const secondToken = loginStep2.data?.data?.token;
    assert.ok(secondToken);

    const oldCheck = await req('GET', '/auth/me', null, firstToken);
    assert.equal(oldCheck.status, 401);

    const newCheck = await req('GET', '/auth/me', null, secondToken);
    assert.equal(newCheck.status, 200);

    // Customer cannot access admin or professional endpoints
    const adminCheck = await req('GET', '/admin/professionals', null, secondToken);
    assert.equal(adminCheck.status, 403);

    // Support ticket creation works
    const sup = await req(
      'POST',
      '/support',
      { category: 'booking_help', subject: 'Automated test ticket', message: 'Testing support ticket endpoint.' },
      secondToken
    );
    assert.equal(sup.status, 201);

    // Professional registration & unverified gating
    const regP = await req('POST', '/auth/register', {
      name: 'Test Pro',
      email: proEmail,
      phone: `8${String(suffix).slice(-9)}`,
      password: 'Password123',
      role: 'professional',
      city: 'Shivamogga',
      acceptedTerms: true,
    });
    assert.equal(regP.status, 201);
    const proToken = regP.data?.data?.token;

    const proEligible = await req('GET', '/service-requests/eligible', null, proToken);
    assert.equal(proEligible.status, 403);
  });

  it('completes Request -> Quotation -> Booking -> Start/End OTP and computes commission split', async () => {
    const suffix = Date.now() + 1;
    const custEmail = `flow_cust_${suffix}@example.com`;
    const proEmail = `flow_pro_${suffix}@example.com`;
    createdEmails.push(custEmail, proEmail);

    const regC = await req('POST', '/auth/register', {
      name: 'Flow Customer',
      email: custEmail,
      phone: `9${String(suffix).slice(-9)}`,
      password: 'Password123',
      role: 'customer',
      city: 'Shivamogga',
      acceptedTerms: true,
    });
    assert.equal(regC.status, 201);
    const custToken = regC.data?.data?.token;

    const regP = await req('POST', '/auth/register', {
      name: 'Flow Pro',
      email: proEmail,
      phone: `8${String(suffix).slice(-9)}`,
      password: 'Password123',
      role: 'professional',
      city: 'Shivamogga',
      acceptedTerms: true,
    });
    assert.equal(regP.status, 201);
    const proToken = regP.data?.data?.token;
    const proUserId = regP.data?.data?.user?.id;

    // Approve the professional profile with Shivamogga coordinates so geo-matching applies
    await Professional.create({
      userId: proUserId,
      city: 'Shivamogga',
      categories: ['plumbing'],
      location: { type: 'Point', coordinates: [75.5681, 13.9299] },
      status: 'approved',
      availability: 'available',
    });

    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const sr = await req(
      'POST',
      '/service-requests',
      {
        category: 'plumbing',
        description: 'Bathroom tap leakage repair needed urgently',
        address: 'Gandhi Nagar, Shivamogga',
        lat: 13.9299,
        lng: 75.5681,
        preferredDate: tomorrow,
        preferredTime: '10:30',
      },
      custToken
    );
    assert.equal(sr.status, 201);
    const requestId = sr.data?.data?.item?._id;
    createdRequestIds.push(requestId);

    const quote = await req(
      'POST',
      '/quotations',
      { requestId, price: 500, etaMinutes: 30, message: 'Can fix within 30 mins' },
      proToken
    );
    assert.equal(quote.status, 201);
    const quotationId = quote.data?.data?.item?._id;

    const bookingRes = await req('POST', '/bookings', { quotationId }, custToken);
    assert.equal(bookingRes.status, 201);
    const bookingId = bookingRes.data?.data?.booking?._id;
    createdBookingIds.push(bookingId);
    assert.equal(bookingRes.data?.data?.booking?.status, 'CONFIRMED');

    const startOtpRes = await req('POST', `/otp/${bookingId}/arrival/generate`, null, custToken);
    assert.equal(startOtpRes.status, 201);
    const startOtp = startOtpRes.data?.data?.otp;
    assert.ok(startOtp);

    const startVerify = await req('POST', `/otp/${bookingId}/arrival/verify`, { otp: startOtp }, proToken);
    assert.equal(startVerify.status, 200);
    assert.equal(startVerify.data?.data?.booking?.status, 'IN_PROGRESS');

    // Mid-job Extra Parts + Customer Approval
    const addPart = await req('POST', `/bookings/${bookingId}/extra-parts`, { title: 'Brass Tap Valve', price: 250 }, proToken);
    assert.equal(addPart.status, 201);
    const partId = addPart.data?.data?.booking?.extraParts?.[0]?._id;
    assert.ok(partId);

    const approvePart = await req('POST', `/bookings/${bookingId}/extra-parts/${partId}/decision`, { decision: 'approve' }, custToken);
    assert.equal(approvePart.status, 200);
    assert.equal(approvePart.data?.data?.booking?.amountPaise, 75000);

    // In-App SOS Emergency Alert during IN_PROGRESS booking pauses OTP & ready until resolved
    const sosRes = await req(
      'POST',
      `/bookings/${bookingId}/sos`,
      { reason: 'Different person at doorstep', lat: 13.9299, lng: 75.5681 },
      custToken
    );
    assert.equal(sosRes.status, 201);
    assert.equal(sosRes.data?.data?.alertCount, 1);

    const pausedReady = await req('POST', `/bookings/${bookingId}/ready`, null, proToken);
    assert.equal(pausedReady.status, 409);

    const sosAdminEmail = `flow_admin_${suffix}@example.com`;
    createdEmails.push(sosAdminEmail);
    const sosAdmin = await User.create({
      name: 'Flow Admin',
      email: sosAdminEmail,
      phone: `7${String(suffix).slice(-9)}`,
      password: 'Password123',
      role: 'admin',
      city: 'Shivamogga',
      sessionTokenId: `flow-admin-${suffix}`,
    });
    const sosAdminToken = jwt.sign({ id: sosAdmin._id, sid: sosAdmin.sessionTokenId }, env.jwtSecret, { expiresIn: '1h' });
    const resolveSosRes = await req('PATCH', `/admin/sos/${bookingId}/resolve`, { note: 'Verified safe' }, sosAdminToken);
    assert.equal(resolveSosRes.status, 200);

    const readyRes = await req('POST', `/bookings/${bookingId}/ready`, null, proToken);
    assert.equal(readyRes.status, 200);
    assert.equal(readyRes.data?.data?.booking?.status, 'COMPLETION_PENDING');

    const endOtpRes = await req('POST', `/otp/${bookingId}/completion/generate`, null, custToken);
    assert.equal(endOtpRes.status, 201);
    const endOtp = endOtpRes.data?.data?.otp;
    assert.ok(endOtp);

    const endVerify = await req('POST', `/otp/${bookingId}/completion/verify`, { otp: endOtp }, proToken);
    assert.equal(endVerify.status, 200);
    assert.equal(endVerify.data?.data?.booking?.status, 'COMPLETED');

    const split = splitAmount(50000, 15);
    assert.equal(split.commissionPaise, 7500);
    assert.equal(split.professionalSharePaise, 42500);
  });

  it('rejects out-of-area requests, enforces customer/analytics RBAC, and invalidates JWT on password reset', async () => {
    const uniq = Date.now() + 2;
    const custEmail = `test_area_${uniq}@example.com`;
    const custReg = await req('POST', '/auth/register', {
      name: 'Area Test Customer',
      email: custEmail,
      phone: `9${String(uniq).slice(-9)}`,
      password: 'Password123',
      role: 'customer',
      city: 'Shivamogga',
      acceptedTerms: true,
    });
    assert.equal(custReg.status, 201);
    const custToken = custReg.data?.data?.token;
    createdEmails.push(custEmail);

    // Out-of-area request (Udupi) must be rejected with 400
    const udupiReq = await req(
      'POST',
      '/service-requests',
      {
        category: 'plumbing',
        description: 'Need plumber in Udupi city center',
        address: 'Udupi Main Road',
        lat: 13.3409,
        lng: 74.7421,
        preferredDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        preferredTime: '11:00',
        urgency: 'normal',
      },
      custToken
    );
    assert.equal(udupiReq.status, 400);

    // Customer cannot access admin/manager customer directory or analytics details
    const custListForbidden = await req('GET', '/admin/customers', null, custToken);
    assert.equal(custListForbidden.status, 403);
    const analyticsForbidden = await req('GET', '/admin/analytics/details?metric=requests', null, custToken);
    assert.equal(analyticsForbidden.status, 403);

    // Password reset rotates sessionTokenId and invalidates existing JWT
    const forgotRes = await req('POST', '/auth/forgot-password', { email: custEmail });
    assert.equal(forgotRes.status, 200);
    const resetOtp = forgotRes.data?.data?.devOtp;
    assert.ok(resetOtp);

    const resetRes = await req('POST', '/auth/reset-password', {
      email: custEmail,
      otp: resetOtp,
      newPassword: 'NewPassword123',
    });
    assert.equal(resetRes.status, 200);

    const staleMe = await req('GET', '/auth/me', null, custToken);
    assert.equal(staleMe.status, 401);
  });

  it('authorizes WebRTC video verification rooms and relays vv:media mute state via Socket.IO', async () => {
    const uniq = Date.now() + 3;
    const proEmail = `test_vv_pro_${uniq}@example.com`;
    const adminEmail = `test_vv_admin_${uniq}@example.com`;
    const custEmail = `test_vv_cust_${uniq}@example.com`;
    createdEmails.push(proEmail, adminEmail, custEmail);

    const proUser = await User.create({
      name: 'VV Pro',
      email: proEmail,
      phone: `7${String(uniq).slice(-9)}`,
      password: 'Password123',
      role: 'professional',
      city: 'Shivamogga',
      sessionTokenId: 'vv-pro-sid',
    });
    const proToken = jwt.sign({ id: proUser._id, sid: 'vv-pro-sid' }, env.jwtSecret, { expiresIn: '1h' });

    await Professional.create({
      userId: proUser._id,
      city: 'Shivamogga',
      categories: ['plumbing'],
      status: 'under_review',
    });

    const custUser = await User.create({
      name: 'VV Cust',
      email: custEmail,
      phone: `6${String(uniq).slice(-9)}`,
      password: 'Password123',
      role: 'customer',
      city: 'Shivamogga',
      sessionTokenId: 'vv-cust-sid',
    });
    const custToken = jwt.sign({ id: custUser._id, sid: 'vv-cust-sid' }, env.jwtSecret, { expiresIn: '1h' });

    const adminUser = await User.create({
      name: 'VV Admin',
      email: adminEmail,
      phone: `8${String(uniq).slice(-9)}`,
      password: 'Password123',
      role: 'admin',
      city: 'Shivamogga',
      sessionTokenId: 'vv-admin-sid',
    });
    const adminToken = jwt.sign({ id: adminUser._id, sid: 'vv-admin-sid' }, env.jwtSecret, { expiresIn: '1h' });

    const reqRes = await req('POST', '/video-verification/request', { preferredSlot: '11:00 AM' }, proToken);
    assert.equal(reqRes.status, 201);
    const sessionId = reqRes.data?.data?.session?._id;
    assert.ok(sessionId);
    createdVideoIds.push(sessionId);

    const startRes = await req('POST', `/video-verification/${sessionId}/start`, null, adminToken);
    assert.equal(startRes.status, 200);
    assert.equal(startRes.data?.data?.session?.status, 'LIVE');

    const connectSocket = (token) => new Promise((resolve, reject) => {
      const s = ioClient(wsUrl, { auth: { token }, transports: ['websocket'] });
      s.once('connect', () => resolve(s));
      s.once('connect_error', reject);
    });

    const [adminSock, proSock, custSock] = await Promise.all([
      connectSocket(adminToken),
      connectSocket(proToken),
      connectSocket(custToken),
    ]);

    try {
      const joinAck = (sock) => new Promise((resolve) => sock.emit('vv:join', sessionId, resolve));
      const aJoin = await joinAck(adminSock);
      assert.equal(aJoin.ok, true);
      const pJoin = await joinAck(proSock);
      assert.equal(pJoin.ok, true);
      const cJoin = await joinAck(custSock);
      assert.equal(cJoin.ok, false);

      const mediaReceived = new Promise((resolve) => proSock.once('vv:media', resolve));
      adminSock.emit('vv:media', { micOn: false, camOn: true });
      const relayed = await mediaReceived;
      assert.equal(relayed.micOn, false);
      assert.equal(relayed.camOn, true);

      const doneRes = await req('POST', `/video-verification/${sessionId}/result`, { result: 'PASSED', notes: 'Clear audio & video' }, adminToken);
      assert.equal(doneRes.status, 200);
      assert.equal(doneRes.data?.data?.session?.status, 'COMPLETED');
    } finally {
      adminSock.disconnect();
      proSock.disconnect();
      custSock.disconnect();
    }
  });
});
