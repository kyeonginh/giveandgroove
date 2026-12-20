import {signInAnonymously, signOut} from 'firebase/auth';
import {onValue, ref, set, update, serverTimestamp, remove} from 'firebase/database';

const el=id=>document.getElementById(id);
export function accessLevel(page){
  return ['screen','gifts','preview'].includes(page)?'device':'admin';
}

// The server compares a derived credential against a private value. No
// password, verifier or role is trusted from sessionStorage or HTML.
async function credential(level,password){
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({
    name:'PBKDF2',salt:encoder.encode('giveandgroove/2026/'+level),iterations:600000,hash:'SHA-256'
  },key,256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

export function operatorLogin({auth,db,page,subscribe,fail,status}){
  const level=accessLevel(page);
  const login=el('login'),password=el('password'),submit=login.querySelector('button');
  const logout=el('logout');
  const english=page==='gifts';
  let stop,timer;
  function prompt(){
    el('connection').textContent='';
    login.hidden=false;
    submit.disabled=false;
  }
  async function lock(){
    stop?.();
    clearTimeout(timer);
    el('content').hidden=true;
    logout.hidden=true;
    const uid=auth.currentUser?.uid;
    // A disconnected device must still be able to sign out locally.
    if(uid)await Promise.race([
      remove(ref(db,'sessions/'+uid)).catch(()=>{}),
      new Promise(resolve=>setTimeout(resolve,1500))
    ]);
    await signOut(auth);
    location.reload();
  }
  function observe(user){
    let opened=false;
    stop=onValue(ref(db,'sessions/'+user.uid),snapshot=>{
      const session=snapshot.val();
      const remaining=session?.level===level ? session.at+43200000-Date.now() : 0;
      if(remaining<=0){
        if(opened)lock();
        else {queueMicrotask(()=>stop?.());prompt();}
        return;
      }
      if(opened)return;
      opened=true;
      timer=setTimeout(lock,remaining);
      login.hidden=true;
      logout.hidden=false;
      subscribe(user);
    },()=>lock());
  }
  logout.onclick=()=>lock();
  login.onsubmit=async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    submit.disabled=true;
    status('');
    let attempt;
    try{
      const value=await credential(level,password.value);
      password.value='';
      const user=auth.currentUser || (await signInAnonymously(auth)).user;
      await set(ref(db,'accessAttempts/'+user.uid),{level,proof:value,at:serverTimestamp()});
      attempt='accessAttempts/'+user.uid;
      await update(ref(db),{[attempt]:null,['sessions/'+user.uid]:{level,at:serverTimestamp()}});
      observe(user);
    }catch(error){
      if(attempt)remove(ref(db,attempt)).catch(()=>{});
      prompt();
      if(error.code==='PERMISSION_DENIED'||error.code==='permission-denied'){
        status(english?'Check your device password.':'암호를 확인해 주세요.');
      }else fail(error,'로그인');
    }
  };
  if(auth.currentUser)observe(auth.currentUser);
  else prompt();
}
