let accessToken = null;
function setAccessToken(t){ accessToken = t; }
function getAccessToken(){ return accessToken; }
function clearAccessToken(){ accessToken = null; }
module.exports = { setAccessToken, getAccessToken, clearAccessToken };
