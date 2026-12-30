import { useState } from "react";

export function initials(name) {
  const words = (name || "").trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "U").slice(0, 2)).toUpperCase();
}

export function ProfileAvatar({ name, src }) {
  const [failed, setFailed] = useState(false);
  return <div className="avatar profile-avatar">
    {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} referrerPolicy="no-referrer" /> : initials(name)}
  </div>;
}
