import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { connectDB } from '../src/config/db.js';
import { User } from '../src/modules/users/user.model.js';
import { SupportTicket } from '../src/modules/support/support.model.js';
import { Notification } from '../src/modules/notifications/notification.model.js';

let server;
let baseUrl;
const createdEmails = [];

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
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api`;
});

after(async () => {
  if (createdEmails.length > 0) {
    const users = await User.find({ email: { $in: createdEmails } }).select('_id');
    const uids = users.map((u) => u._id);
    await SupportTicket.deleteMany({ userId: { $in: uids } });
    await Notification.deleteMany({ userId: { $in: uids } });
    await User.deleteMany({ _id: { $in: uids } });
  }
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
});
