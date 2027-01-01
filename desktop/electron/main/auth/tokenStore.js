let accessToken = null;
function setAccessToken(t){ accessToken = t; }
function getAccessToken(){ return accessToken; }
module.exports = { setAccessToken, getAccessToken };
