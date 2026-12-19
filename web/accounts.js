import {
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, reload
} from 'firebase/auth';
import {onValue, ref, serverTimestamp, set, update} from 'firebase/database';

const el=id=>document.getElementById(id);
const names={staff:'스태프',display:'송출 담당',manager:'운영진',admin:'총관리자'};
const screens={
  admin:['admin','manager'],screen:['admin','display'],
  staff:['admin','manager','staff'],gifts:['admin','manager','staff'],sales:['admin','manager','staff']
};
const routes={
  admin:['admin/','행사 관리'],screen:['screen/','송출 화면'],
  staff:['staff/','기부 내역'],gifts:['donate/','기부 기록'],sales:['payment/','결제 기록']
};

function button(text,action,style=''){
  const node=document.createElement('button');
  node.type='button';
  node.textContent=text;
  node.className=style;
  node.onclick=action;
  return node;
}

export function operatorLogin({auth,db,page,link,subscribe,fail,status}){
  const login=el('login'),email=el('email'),password=el('password');
  const title=login.querySelector('h1'),original=title.textContent;
  const submit=login.querySelector('button'),passwordLabel=password.parentElement;
  const links=document.createElement('div');
  links.className='auth-links';
  login.append(links);
  const account=document.createElement('section');
  account.className='panel narrow account';
  account.hidden=true;
  login.after(account);
  const notice=document.createElement('p');
  notice.className='auth-message';
  notice.setAttribute('role','status');
  const actions=document.createElement('div');
  actions.className='account-actions';
  const heading=document.createElement('h1'),identity=document.createElement('small');
  account.append(heading,identity,notice,actions);

  el('connection').textContent='';
  auth.languageCode=document.documentElement.lang;
  const copy=(ko,en)=>page==='gifts'?en:ko;
  function form(mode){
    const signup=mode==='signup',reset=mode==='reset';
    login.hidden=false;
    status('');
    title.textContent=signup?copy('운영진 회원가입','Staff sign up'):reset?copy('비밀번호 찾기','Forgot password?'):original;
    password.value='';
    passwordLabel.hidden=password.disabled=reset;
    password.autocomplete=signup?'new-password':'current-password';
    password.minLength=signup?8:1;
    password.placeholder=signup?copy('8자 이상','At least 8 characters'):'';
    submit.textContent=signup?copy('인증 메일 받기','Send verification email'):reset?copy('재설정 메일 받기','Send reset email'):copy('로그인','Sign in');
    links.replaceChildren();
    if(mode==='login'){
      const signupLink=document.createElement('a');
      signupLink.href=link('admin/')+'#signup';
      signupLink.textContent=copy('회원가입','Sign up');
      if(page==='admin')signupLink.onclick=e=>{e.preventDefault();form('signup');};
      links.append(signupLink,button(copy('비밀번호 찾기','Forgot password?'),()=>form('reset')));
    }else{
      const hint=document.createElement('small');
      hint.textContent=signup?copy('이메일 인증 후 총관리자가 승인하면 운영 화면을 사용할 수 있어요.','Verify your email and request access from an administrator.'):copy('가입한 이메일로 비밀번호 재설정 링크를 보내요.','Enter your email to receive a password reset link.');
      links.append(hint,button(copy('로그인으로 돌아가기','Back to sign in'),()=>form('login')));
    }
    login.onsubmit=async e=>{
      e.preventDefault();
      if(submit.disabled)return;
      const address=email.value.trim();
      status('');
      submit.disabled=links.inert=true;
      try{
        if(reset){
          try{await sendPasswordResetEmail(auth,address);}
          catch(error){if(error.code!=='auth/user-not-found')throw error;}
          form('login');
          status(copy('가입한 주소라면 재설정 메일이 발송돼요. 스팸함도 확인해 주세요.','If this address is registered, check your inbox for a reset link.'));
          return;
        }
        const method=signup?createUserWithEmailAndPassword:signInWithEmailAndPassword;
        const {user}=await method(auth,address,password.value);
        if(signup)await sendVerification(user);
        observe(user);
      }catch(error){
        if(error.code==='auth/email-already-in-use')status(copy('이미 가입한 이메일이에요. 로그인하거나 비밀번호 찾기를 이용해 주세요.','This address is already registered. Sign in or reset your password.'));
        else if(['auth/weak-password','auth/password-does-not-meet-requirements'].includes(error.code))status(copy('더 강한 비밀번호로 다시 시도해 주세요.','Please use a stronger password.'));
        else fail(error,signup?'회원가입':reset?'재설정 메일 발송':'로그인');
      }finally{
        password.value='';
        submit.disabled=links.inert=false;
      }
    };
  }

  async function sendVerification(user){
    try{
      await sendEmailVerification(user);
      status(copy('인증 메일을 보냈어요. 메일의 링크를 열고 이 화면으로 돌아오세요.','Open the verification link in your email, then return here.'));
    }catch(error){fail(error,'인증 메일 발송');}
  }

  function requestAccess(user){
    const application=ref(db,'operators/'+user.uid);
    const apply=button(user.emailVerified?copy('승인 신청','Request access'):copy('인증 완료 후 승인 신청','Request access after verification'),async()=>{
      actions.inert=true;
      status('');
      try{
        await reload(user);
        if(!user.emailVerified){
          status(copy('이메일 인증을 먼저 완료해 주세요.','Verify your email first.'));
          return;
        }
        await user.getIdToken(true);
        await set(application,{email:user.email,at:serverTimestamp()});
      }catch(error){fail(error,'승인 신청');}
      finally{actions.inert=false;}
    },'primary');
    const resend=button(copy('인증 메일 다시 받기','Resend verification email'),async()=>{
      resend.disabled=true;
      await sendVerification(user);
      setTimeout(()=>{resend.disabled=false;},30000);
    });
    const bootstrap=document.createElement('details');
    bootstrap.className='setup';
    bootstrap.innerHTML=page==='gifts'?'<summary>Administrator setup</summary><p>For initial setup, assign the admin role to this UID in Firebase.</p><input readonly aria-label="My UID">':'<summary>최초 총관리자 설정</summary><p>처음 한 번만 Firebase 데이터에서 roles 아래에 내 UID를 키로, admin을 문자열 값으로 저장하세요.</p><input readonly aria-label="내 UID">';
    const uid=bootstrap.querySelector('input');
    uid.value=user.uid;
    uid.onfocus=()=>uid.select();
    // Only a verified email from this account may enter the administrator's queue.
    onValue(application,snapshot=>{
      const pending=snapshot.exists();
      heading.textContent=pending?copy('승인 대기 중','Pending approval'):user.emailVerified?copy('운영진 승인 신청','Request staff access'):copy('이메일 인증','Verify email');
      notice.textContent=pending?copy('총관리자가 승인하면 이 화면이 자동으로 바뀌어요.','This page will update once approved.'):
        user.emailVerified?copy('승인을 신청하면 총관리자에게 이메일이 표시돼요.','The administrator will see your email address.'):copy('인증 메일의 링크를 연 다음 아래 버튼으로 승인을 신청하세요.','Open the link in your email before requesting access.');
      actions.replaceChildren();
      if(!pending){
        actions.append(apply);
        if(!user.emailVerified)actions.append(resend);
      }else status('');
      actions.append(bootstrap);
    },error=>{
      heading.textContent=copy('승인 신청 연결 대기','Unable to check access');
      notice.textContent=copy('총관리자에게 최신 계정 관리 규칙이 게시됐는지 확인해 주세요.','Ask the administrator to check account permissions.');
      actions.replaceChildren(button(copy('다시 시도','Retry'),()=>location.reload()),bootstrap);
      fail(error,'승인 신청 조회');
    });
  }

  function observe(user){
    login.hidden=true;
    el('logout').hidden=false;
    el('logout').onclick=async()=>{
      await signOut(auth);
      location.replace(link(routes[page][0]));
    };
    el('connection').textContent='';
    identity.textContent=user.email;
    let opened=false;
    onValue(ref(db,'roles/'+user.uid),snapshot=>{
      // Rebuild all listeners and remove any previous privileged UI on a role change.
      if(opened){location.reload();return;}
      opened=true;
      const role=snapshot.val();
      if(!role){
        account.hidden=false;
        requestAccess(user);
        return;
      }
      status('');
      if(!screens[page].includes(role)){
        account.hidden=false;
        heading.textContent=copy(names[role] || '접근 권한 확인','Available screens');
        notice.textContent=copy('이 계정으로 사용할 화면을 선택해 주세요.','Choose a screen available to this account.');
        for(const [key,[path,label]] of Object.entries(routes)){
          if(!screens[key].includes(role))continue;
          const a=document.createElement('a');
          a.href=link(path);
          a.className='primary';
          a.textContent=copy(label,{admin:'Admin',screen:'Screen',staff:'Staff',gifts:'Donate',sales:'Payment'}[key]);
          actions.append(a);
        }
        return;
      }
      subscribe(user,role);
    },error=>{
      el('content').hidden=true;
      fail(error,'계정 역할 조회');
    });
  }
  if(auth.currentUser)observe(auth.currentUser);
  else form(location.hash==='#signup'?'signup':'login');
}

export function teamManagement(db,user,link){
  const panel=el('team'),open=el('open-team'),feedback=el('team-status');
  const url=new URL(link('admin/'));
  url.hash='signup';
  open.hidden=false;
  open.onclick=()=>panel.showModal();
  el('invite').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(url.href);
      feedback.textContent='가입 링크를 복사했어요. 운영진에게 공유해 주세요.';
    }catch{
      el('invite-url').hidden=false;
      el('invite-url').value=url.href;
      el('invite-url').select();
    }
  };
  let roles,applications;
  function draw(){
    if(!roles || !applications)return;
    const ids=new Set([...Object.keys(applications),...Object.keys(roles)]);
    const pending=el('pending'),members=el('members');
    pending.replaceChildren();
    members.replaceChildren();
    for(const uid of ids){
      const role=roles[uid],self=uid===user.uid;
      const name=self?user.email:applications[uid]?.email || uid;
      const row=document.createElement('li');
      const label=document.createElement('div');
      label.textContent=name;
      const detail=document.createElement('small');
      detail.textContent=role?names[role]+(self?' (나)':''):'승인 대기';
      label.append(detail);
      row.append(label);
      (role?members:pending).append(row);
      if(self)continue;
      const select=document.createElement('select');
      select.setAttribute('aria-label',name+' 역할');
      for(const [value,title] of Object.entries(names))select.add(new Option(title,value));
      select.value=role || 'staff';
      async function change(next){
        const verb=next?(role?'변경':'승인'):role?'운영진 삭제':'신청 거절';
        const prompt=next?name+' 님을 '+names[next]+' 역할로 '+verb+'할까요?':
          name+' 님의 '+(role?'운영 권한과 명단 정보를 삭제할까요? 로그인 계정은 유지돼요.':'신청을 거절할까요?');
        if(!confirm(prompt))return;
        feedback.textContent='저장 중…';
        try{
          const changes={['roles/'+uid]:next};
          if(!next)changes['operators/'+uid]=null;
          await update(ref(db),changes);
          feedback.textContent=verb+' 완료';
        }catch{feedback.textContent='저장하지 못했어요. 총관리자 권한과 연결을 확인해 주세요.';}
      }
      const save=button(role?'변경':'승인',()=>change(select.value),'primary');
      select.onchange=()=>{save.disabled=select.value===role;};
      save.disabled=Boolean(role);
      row.append(select,save,button(role?'삭제':'거절',()=>change(null),'danger'));
    }
    open.textContent='계정 관리'+(pending.childElementCount?' ('+pending.childElementCount+')':'');
    if(!pending.childElementCount)pending.textContent='대기 중인 신청이 없어요.';
  }
  function unavailable(){
    feedback.textContent='계정 목록을 열 수 없어요. Firebase에 최신 규칙을 게시한 뒤 새로고침하세요.';
  }
  onValue(ref(db,'operators'),s=>{applications=s.val() || {};draw();},unavailable);
  onValue(ref(db,'roles'),s=>{roles=s.val() || {};draw();},unavailable);
}
