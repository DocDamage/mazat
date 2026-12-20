export async function sha256(bytes){
  const d=await crypto.subtle.digest("SHA-256",bytes);
  return [...new Uint8Array(d)].map(n=>n.toString(16).padStart(2,"0")).join("");
}
