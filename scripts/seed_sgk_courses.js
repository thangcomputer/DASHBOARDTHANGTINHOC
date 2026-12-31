'use strict';

require('dotenv').config();
const mongoose = require('mongoose');
const GiaSuTinHoc24hClass = require('../models/GiaSuTinHoc24hClass');
const { seedSgkCourses } = require('../services/sgkCourseSeedService');

async function main() {
  await mongoose.connect(process.env.MONGODB_URI, { retryWrites: false });
  const result = await seedSgkCourses('SGK seed script');

  const classes = await GiaSuTinHoc24hClass.find({
    slug: { $regex: /^tin-hoc-lop-(4|5|6|7|8|9|10|11|12)-/ },
  })
    .select('name slug grade track visibilityMode isActive')
    .sort({ grade: 1, sortOrder: 1 })
    .lean();

  console.log(JSON.stringify({ result, classes }, null, 2));
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
