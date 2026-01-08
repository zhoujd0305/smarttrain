const https = require('https');
const http = require('http');

const options = {
  hostname: 'localhost',
  port: 3003,
  path: '/api/users/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
};

const req = http.request(options, (res) => {
  console.log(`statusCode: ${res.statusCode}`);
  console.log('headers:', res.headers);

  res.on('data', (d) => {
    process.stdout.write(d);
  });
});

req.on('error', (error) => {
  console.error('error:', error);
});

req.write(JSON.stringify({ email: 'admin@example.com', password: 'Admin@123' }));
req.end();
