import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../modules/users/user.model.js';
import { Professional } from '../modules/professionals/professional.model.js';

const PASSWORD = 'Demo@12345';

const PROS = [
  // Plumbing (2)
  { name: 'Ramesh Gowda', email: 'ramesh.plumbing@sb.test', phone: '9845011001', category: 'plumbing', skills: ['Pipe repair', 'Tap fitting', 'Water tank cleaning'], exp: 6, area: 'Gandhi Nagar', coords: [75.5612, 13.9345] },
  { name: 'Mahesh Naik', email: 'mahesh.plumbing@sb.test', phone: '9845011002', category: 'plumbing', skills: ['Leakage fixing', 'Bathroom fitting', 'Motor plumbing'], exp: 4, area: 'Vinoba Nagar', coords: [75.5740, 13.9260] },
  // Electrical (2)
  { name: 'Suresh Shetty', email: 'suresh.electrical@sb.test', phone: '9845011003', category: 'electrical', skills: ['Wiring', 'MCB & Inverter', 'Fan installation'], exp: 8, area: 'Kuvempu Nagar', coords: [75.5585, 13.9225] },
  { name: 'Kiran Hegde', email: 'kiran.electrical@sb.test', phone: '9845011004', category: 'electrical', skills: ['Switchboard repair', 'Geyser wiring', 'Earthing'], exp: 5, area: 'Jayanagar', coords: [75.5810, 13.9380] },
  // Carpentry (2)
  { name: 'Prakash Acharya', email: 'prakash.carpentry@sb.test', phone: '9845011005', category: 'carpentry', skills: ['Door lock repair', 'Cupboard hinges', 'Wood polish'], exp: 9, area: 'Durgigudi', coords: [75.5695, 13.9310] },
  { name: 'Vinay Kulkarni', email: 'vinay.carpentry@sb.test', phone: '9845011006', category: 'carpentry', skills: ['Modular kitchen', 'Bed repair', 'Shelf fitting'], exp: 5, area: 'Gopalagowda Extn', coords: [75.5530, 13.9390] },
  // Painting (2)
  { name: 'Anand Rao', email: 'anand.painting@sb.test', phone: '9845011007', category: 'painting', skills: ['Interior painting', 'Wall putty', 'Waterproofing'], exp: 7, area: 'Vidya Nagar', coords: [75.5765, 13.9210] },
  { name: 'Deepak Poojary', email: 'deepak.painting@sb.test', phone: '9845011008', category: 'painting', skills: ['Exterior emulsion', 'Texture paint', 'Primer'], exp: 4, area: 'Tilak Nagar', coords: [75.5650, 13.9250] },
  // AC repair (2)
  { name: 'Santosh Kumar', email: 'santosh.ac@sb.test', phone: '9845011009', category: 'ac-repair', skills: ['AC gas refill', 'Jet service', 'PCB repair'], exp: 6, area: 'B.H. Road', coords: [75.5715, 13.9285] },
  { name: 'Nithin Bhat', email: 'nithin.ac@sb.test', phone: '9845011010', category: 'ac-repair', skills: ['Split AC install', 'Compressor check', 'Cooling issue'], exp: 5, area: 'Savalanga Road', coords: [75.5635, 13.9370] },
  // Home cleaning (2)
  { name: 'Lakshmi Devi', email: 'lakshmi.cleaning@sb.test', phone: '9845011011', category: 'home-cleaning', skills: ['Deep home cleaning', 'Kitchen degreasing', 'Bathroom sanitize'], exp: 5, area: 'Mallikarjuna Nagar', coords: [75.5790, 13.9330] },
  { name: 'Manjunath K', email: 'manjunath.cleaning@sb.test', phone: '9845011012', category: 'home-cleaning', skills: ['Sofa shampooing', 'Tank cleaning', 'Floor scrubbing'], exp: 3, area: 'RML Nagar', coords: [75.5570, 13.9275] },
  // Appliance repair (2)
  { name: 'Harish Gowda', email: 'harish.appliance@sb.test', phone: '9845011013', category: 'appliance-repair', skills: ['Washing machine', 'Refrigerator', 'Microwave'], exp: 7, area: 'Nehru Nagar', coords: [75.5725, 13.9355] },
  { name: 'Chetan Patel', email: 'chetan.appliance@sb.test', phone: '9845011014', category: 'appliance-repair', skills: ['RO water purifier', 'Induction stove', 'Mixer grinder'], exp: 4, area: 'Basaveshwara Nagar', coords: [75.5600, 13.9195] },
];

const CUSTOMERS = [
  { name: 'Asha Hegde', email: 'asha.cust@sb.test', phone: '9845022001' },
  { name: 'Darshan Gowda', email: 'darshan.cust@sb.test', phone: '9845022002' },
  { name: 'Kavya Shetty', email: 'kavya.cust@sb.test', phone: '9845022003' },
  { name: 'Nikhil Rao', email: 'nikhil.cust@sb.test', phone: '9845022004' },
  { name: 'Pooja Bhat', email: 'pooja.cust@sb.test', phone: '9845022005' },
  { name: 'Rohan Kulkarni', email: 'rohan.cust@sb.test', phone: '9845022006' },
  { name: 'Sneha Naik', email: 'sneha.cust@sb.test', phone: '9845022007' },
  { name: 'Varun Acharya', email: 'varun.cust@sb.test', phone: '9845022008' },
  { name: 'Divya Joshi', email: 'divya.cust@sb.test', phone: '9845022009' },
  { name: 'Tejas Kumar', email: 'tejas.cust@sb.test', phone: '9845022010' },
];

await connectDB();

let proCreated = 0;
for (const p of PROS) {
  let user = await User.findOne({ $or: [{ email: p.email }, { phone: p.phone }] });
  if (!user) {
    user = await User.create({
      name: p.name,
      email: p.email,
      phone: p.phone,
      password: PASSWORD,
      role: 'professional',
      city: 'Shivamogga',
      status: 'active',
    });
  }
  const existingProfile = await Professional.findOne({ userId: user._id });
  if (!existingProfile) {
    await Professional.create({
      userId: user._id,
      bio: `Verified ${p.category.replace('-', ' ')} specialist serving ${p.area}, Shivamogga.`,
      categories: [p.category],
      skills: p.skills,
      experienceYears: p.exp,
      serviceAreas: [p.area, 'Shivamogga'],
      city: 'Shivamogga',
      location: { type: 'Point', coordinates: p.coords },
      availability: 'available',
      status: 'approved',
      addedByAdmin: true,
    });
    proCreated++;
  }
}

let custCreated = 0;
for (let i = 0; i < CUSTOMERS.length; i++) {
  const c = CUSTOMERS[i];
  const exists = await User.findOne({ $or: [{ email: c.email }, { phone: c.phone }] });
  if (!exists) {
    await User.create({
      name: c.name,
      email: c.email,
      phone: c.phone,
      password: PASSWORD,
      role: 'customer',
      city: 'Shivamogga',
      status: 'active',
      referralCode: `SBSHV${String(i + 1).padStart(2, '0')}`,
    });
    custCreated++;
  }
}

console.log(`SEED_DONE prosCreated=${proCreated} customersCreated=${custCreated}`);
await mongoose.disconnect();
