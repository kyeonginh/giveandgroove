// The same public project settings as docs/config.js. Only Pages has the
// dedicated staff credentials. Firebase rules are enforced for every write.
const signIn = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=AIzaSyAUK_AvwH12fxHKQrvVhFvERY69KFtnR1g';
const database = 'https://interaction-tree-default-rtdb.asia-southeast1.firebasedatabase.app';
const encoder = new TextEncoder();

// The unattended receiver uses a non-deliverable Firebase login. Only
// this specific service alias is accepted in place of a full email address.
function staffEmail(env) {
  const id = env.WALL_STAFF_EMAIL?.trim();
  return id === 'wall_staff' ? 'wall_staff@giveandgroove.invalid' : id;
}

export function configuration(env) {
  const email = staffEmail(env);
  const password = env.WALL_STAFF_PASSWORD;
  if (!email || !password) return 'pending';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password.trim() ||
      [email, email.split('@')[0]].includes(password.trim())) return 'invalid';
  return 'configured';
}

async function paymentId(sid, pid) {
  // Match the original Python importer, including its JSON separator.
  const pair = '[' + JSON.stringify(sid) + ', ' + JSON.stringify(pid.toLowerCase()) + ']';
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(pair)));
  return 'payment_' + Array.from(bytes, b=>b.toString(16).padStart(2,'0')).join('');
}

function roundStart(round) {
  // Reset uses a Firebase push ID. Its first 8 digits encode creation time.
  if (round === 'first') return 0;
  if (!/^[-_A-Za-z0-9]{20}$/.test(round)) throw new Error('Invalid round');
  const digits = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
  return [...round.slice(0,8)].reduce((ms,c)=>64*ms+digits.indexOf(c),0);
}

async function json(result) {
  if (!result.ok) throw new Error('Firebase unavailable');
  return result.json();
}

// Cache only the short-lived ID token within a worker instance. Do not
// share in-flight requests between Cloudflare request contexts.
let session;
async function staff(env, send) {
  const email = staffEmail(env);
  if (session?.email === email && session.until > Date.now()) return session;
  const login = await json(await send(signIn, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({email,password:env.WALL_STAFF_PASSWORD,returnSecureToken:true})
  }));
  if (!login.idToken || !/^[\w-]{1,128}$/.test(login.localId)) throw new Error('Staff login failed');
  session = {email,uid:login.localId,token:login.idToken,
    until:Date.now()+Math.min(3000,Number(login.expiresIn)-60)*1000};
  return session;
}

export async function recordSale(env, event, transport=fetch) {
  const {sid, data:{pid,captured_at}} = event;
  const paid = Date.parse(captured_at);
  if (sid === 'synthetic-verification-only' || (env.PAYHERE_SID && env.PAYHERE_SID !== sid)) return 'ignored';
  const start = env.PAYHERE_START ? Date.parse(env.PAYHERE_START) : 0;
  const end = env.PAYHERE_END ? Date.parse(env.PAYHERE_END) : Infinity;
  if (!(start < end)) throw new Error('Invalid payment window');
  if (paid < start || paid >= end) return 'inactive';
  if (configuration(env) !== 'configured') throw new Error('Missing staff credentials');

  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), 8000);
  const send = (url,init)=>transport(url,{...init,signal:controller.signal,redirect:'manual'});
  try {
    const user = await staff(env,send);
    const db = async (path,init)=>{
      const result = await send(database+'/'+path+'.json?auth='+encodeURIComponent(user.token),init);
      if (result.status === 401 && result.headers.get('www-authenticate') && session===user) session=undefined;
      return result;
    };
    const read = path=>db(path).then(json);
    const control = async()=>await read('wall/live/control') ?? {round:'first',closed:false};
    const [role, current] = await Promise.all([read('roles/'+user.uid),control()]);
    if (role !== 'staff') throw new Error('Expected staff');
    const {round,closed} = current;
    if (closed === true || (env.WALL_ROUND && round !== env.WALL_ROUND)) return 'inactive';
    if (closed !== false) throw new Error('Invalid control');
    if (paid < roundStart(round)) return 'inactive';

    const path = 'wall/live/rounds/'+round+'/events/'+await paymentId(sid,pid);
    const entry = {field:'sales',action:'add',value:1,owner:user.uid,at:{'.sv':'timestamp'}};
    // The database atomically enforces !data.exists(), current round and open gate.
    const written = await db(path,{method:'PUT',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(entry)});
    if (written.ok) return 'added';
    if (written.status === 401 || written.status === 403) {
      const existing = await read(path);
      if (existing?.field==='sales' && existing.action==='add' && existing.value===1) return 'duplicate';
      const latest = await control();
      if (latest.closed===true || latest.round!==round) return 'inactive';
    }
    throw new Error('Write failed');
  } finally {
    clearTimeout(timer);
  }
}
