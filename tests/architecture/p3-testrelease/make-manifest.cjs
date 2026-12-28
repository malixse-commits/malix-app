'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const files = Object.fromEntries(['evidence.js','review.html','review.js'].map(name=>[name,createHash('sha256').update(fs.readFileSync(path.join(__dirname,name))).digest('hex')]));
console.log(JSON.stringify({generation:'p3-testrelease-review-v3',files},null,2));

