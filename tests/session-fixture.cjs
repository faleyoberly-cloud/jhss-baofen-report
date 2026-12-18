// Isolated Request objects only. Ephemeral credentials for the in-memory handler fixtures.
const {randomBytes,createHmac}=require('node:crypto');
const site='https://baofen.jhss.vip';
const env={BAOFEN_SESSION_SECRET:randomBytes(32).toString('hex'),JHSS_MP_HMAC_SECRET:randomBytes(32).toString('hex')};
const writes={origin:site,'Content-Type':'application/json','X-Requested-With':'JHSS-Baofen'};
function session(role,expires=Math.floor(Date.now()/1000)+600){
  const value=['v1',role,expires,randomBytes(16).toString('hex')].join('.');
  return {...writes,cookie:'__Host-baofen='+value+'.'+createHmac('sha256',env.BAOFEN_SESSION_SECRET).update('session:'+value).digest('hex')};
}
module.exports={site,env,writes,session};
