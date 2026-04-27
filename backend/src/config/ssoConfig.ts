// SSO Configuration

// IP Whitelist for SSO requests
export const SSO_IP_WHITELIST = [
  //'10.11.107.12', // OA System IP
  '58.34.190.91',  // New OA System IP from provided code
  'localhost',    // Local testing
  '127.0.0.1'     // Local testing
];

// SSO Safecode for token verification
export const SSO_SAFECODE = 'X7kPj9mQ2rT5bV8nZ';

// SSO Request Timeout (in seconds)
export const SSO_REQUEST_TIMEOUT = 60;

// SSO Token Expiry (same as JWT, 7 days by default)
export const SSO_TOKEN_EXPIRY = '7d';
