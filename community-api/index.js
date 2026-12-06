const cors = (origin) => ({
  "Access-Control-Allow-Origin": origin === "https://oluwafemoli.github.io" ? origin : "https://oluwafemoli.github.io",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
});
const json = (data, status=200, origin="") => new Response(JSON.stringify(data), {status,headers:{...cors(origin),"Content-Type":"application/json","Cache-Control":"no-store"}});
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const hex = b => [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
const hash = async s => hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
const clean = (s,n) => String(s??"").trim().slice(0,n);
async function passwordHash(password,saltHex){
  const salt=Uint8Array.from(saltHex.match(/.{2}/g).map(x=>parseInt(x,16)));
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:100000,hash:"SHA-256"},key,256));
}
async function body(req){try{return await req.json()}catch{return {}}}
async function auth(req,env){
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token)return null;
  const row=await env.DB.prepare("SELECT u.id,u.name,u.email,u.username,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(await hash(token),now()).first();
  return row||null;
}
const categories=["Science","Arts & Humanities","Commercial","Social Sciences","Technology & Computing","Languages","General exam preparation","JAMB","WAEC","NECO"];
async function issueSession(user,env){
  const token=hex(crypto.getRandomValues(new Uint8Array(32))),created=now(),expires=new Date(Date.now()+30*864e5).toISOString();
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)").bind(await hash(token),user.id,expires,created).run();
  return {token,expiresAt:expires,user};
}
export default {
 async fetch(req,env){
  const origin=req.headers.get("Origin")||"";
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors(origin)});
  try{
   if(!env.DB)return json({error:"Community database is not connected. Configure the D1 binding named DB."},503,origin);
   const url=new URL(req.url),path=url.pathname.replace(/\/+$/,"")||"/";let m;
   if(path==="/health")return json({ok:true,service:"Bojii School Community API"},200,origin);
   if(path==="/api/auth/register"&&req.method==="POST"){
    const b=await body(req),name=clean(b.name,80),email=clean(b.email,180).toLowerCase(),usernameInput=clean(b.username,24).toLowerCase(),username=usernameInput||("user_"+hex(crypto.getRandomValues(new Uint8Array(4)))),role=["student","tutor","guest"].includes(b.role)?b.role:"student",password=String(b.password||"");
    const adminEmails=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim()),isAdminIdentity=adminEmails.includes(email)&&username==="useranme@dvoltty";
    if(name.length<2||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||(!/^[a-z0-9_]{3,24}$/.test(username)&&!isAdminIdentity)||password.length<8)return json({error:"Enter a valid name, email, username and password of at least 8 characters."},400,origin);
    const finalRole=isAdminIdentity?"admin":role;const salt=hex(crypto.getRandomValues(new Uint8Array(16))),pass=await passwordHash(password,salt),user={id:id(),name,email,username,role:finalRole};
    try{await env.DB.prepare("INSERT INTO users(id,name,email,username,role,password_salt,password_hash,profile_json,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(user.id,name,email,username,finalRole,salt,pass,JSON.stringify(b.profile||{}),now()).run();}
    catch(e){return json({error:"That email or username is already registered."},409,origin)}
    return json(await issueSession(user,env),201,origin);
   }
   if(path==="/api/auth/login"&&req.method==="POST"){
    const b=await body(req),email=clean(b.email,180).toLowerCase(),password=String(b.password||"");
    const row=await env.DB.prepare("SELECT id,name,email,username,role,password_salt,password_hash FROM users WHERE email=? COLLATE NOCASE OR username=? COLLATE NOCASE").bind(email,email).first();
    if(!row||await passwordHash(password,row.password_salt)!==row.password_hash)return json({error:"Email or password is incorrect."},401,origin);
    const adminEmails=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());
    if(adminEmails.includes(row.email.toLowerCase())&&row.role!=="admin"){await env.DB.prepare("UPDATE users SET role='admin' WHERE id=?").bind(row.id).run();row.role="admin";}
    const user={id:row.id,name:row.name,email:row.email,username:row.username,role:row.role};
    return json(await issueSession(user,env),200,origin);
   }
   if(path==="/api/leaderboard"&&req.method==="GET"){
    const category=clean(url.searchParams.get("category")||"challenge",20).toLowerCase(),period=clean(url.searchParams.get("period")||"weekly",20).toLowerCase();
    const typeClause=category==="challenge"?"1=1": "LOWER(r.exam_type)=?";
    const periodClause=period==="daily"?"date(r.created_at)=date('now')":period==="weekly"?"date(r.created_at)>=date('now','-6 days')":"1=1";
    const stmt=category==="challenge"?env.DB.prepare("SELECT r.id,u.name,u.username,r.exam_type,r.subject,r.score,r.total,r.created_at FROM exam_results r JOIN users u ON u.id=r.user_id WHERE "+periodClause+" ORDER BY r.score DESC,r.created_at DESC LIMIT 100"):env.DB.prepare("SELECT r.id,u.name,u.username,r.exam_type,r.subject,r.score,r.total,r.created_at FROM exam_results r JOIN users u ON u.id=r.user_id WHERE "+typeClause+" AND "+periodClause+" ORDER BY r.score DESC,r.created_at DESC LIMIT 100").bind(category);
    const rows=await stmt.all();return json({results:rows.results},200,origin);
   }
   const user=await auth(req,env);
   if(!user)return json({error:"Please sign in to use the Bojii School community."},401,origin);
   if(path==="/api/auth/me"&&req.method==="GET"){const row=await env.DB.prepare("SELECT profile_json FROM users WHERE id=?").bind(user.id).first();let profile={};try{profile=JSON.parse(row?.profile_json||"{}")}catch{}return json({user,profile},200,origin);}
   if(path==="/api/auth/logout"&&req.method==="POST"){
    const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await hash(token)).run();return json({ok:true},200,origin);
   }
   if(path==="/api/questions"&&req.method==="GET"){
    const exam=clean(url.searchParams.get("exam")||"CBT",20).toUpperCase(),subject=clean(url.searchParams.get("subject"),100);
    if(!subject)return json({questions:[]},200,origin);
    const rows=await env.DB.prepare("SELECT id,exam_type,subject,question_text,option_a,option_b,option_c,option_d,correct_option,explanation,source_year FROM exam_questions WHERE is_published=1 AND exam_type=? AND subject=? ORDER BY RANDOM() LIMIT 200").bind(exam,subject).all();
    return json({questions:rows.results},200,origin);
   }
   if(path==="/api/students/search"&&req.method==="GET"){
    const q=clean(url.searchParams.get("q"),40);
    if(q.length<2)return json({students:[]},200,origin);
    const rows=await env.DB.prepare("SELECT id,name,username,role,profile_json,created_at FROM users WHERE id<>? AND role='student' AND (username LIKE ? OR name LIKE ?) ORDER BY name LIMIT 30").bind(user.id,"%"+q+"%","%"+q+"%").all();
    const students=[];
    for(const row of rows.results){
      const pair=await env.DB.prepare("SELECT 1 FROM friendships WHERE (user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?)").bind(user.id,row.id,row.id,user.id).first();
      const sent=await env.DB.prepare("SELECT id FROM friend_requests WHERE sender_id=? AND receiver_id=? AND status='pending'").bind(user.id,row.id).first();
      const received=await env.DB.prepare("SELECT id FROM friend_requests WHERE sender_id=? AND receiver_id=? AND status='pending'").bind(row.id,user.id).first();
      let profile={};try{profile=JSON.parse(row.profile_json||"{}")}catch{}
      students.push({id:row.id,name:row.name,username:row.username,role:row.role,school:clean(profile.school,120),state:clean(profile.state,60),examGoal:clean(profile.examGoal,100),subjects:clean(profile.subjects,180),friendStatus:pair?"friends":sent?"request_sent":received?"request_received":"none",requestId:received?.id||sent?.id||null});
    }
    return json({students},200,origin);
   }
   if(path==="/api/friends"&&req.method==="GET"){
    const rows=await env.DB.prepare("SELECT u.id,u.name,u.username,u.role,f.created_at FROM friendships f JOIN users u ON u.id=CASE WHEN f.user_a_id=? THEN f.user_b_id ELSE f.user_a_id END WHERE f.user_a_id=? OR f.user_b_id=? ORDER BY f.created_at DESC LIMIT 200").bind(user.id,user.id,user.id).all();
    return json({friends:rows.results},200,origin);
   }
   if(path==="/api/friend-requests"&&req.method==="GET"){
    const incoming=await env.DB.prepare("SELECT r.id,r.created_at,u.name,u.username,u.role FROM friend_requests r JOIN users u ON u.id=r.sender_id WHERE r.receiver_id=? AND r.status='pending' ORDER BY r.created_at DESC LIMIT 100").bind(user.id).all();
    const outgoing=await env.DB.prepare("SELECT r.id,r.created_at,u.name,u.username,u.role FROM friend_requests r JOIN users u ON u.id=r.receiver_id WHERE r.sender_id=? AND r.status='pending' ORDER BY r.created_at DESC LIMIT 100").bind(user.id).all();
    return json({incoming:incoming.results,outgoing:outgoing.results},200,origin);
   }
   m=path.match(/^\/api\/friend-requests\/([a-z0-9_]{3,24})$/i);
   if(m&&req.method==="POST"){
    const target=await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE AND role='student'").bind(m[1]).first();
    if(!target)return json({error:"Student account not found."},404,origin);
    if(target.id===user.id)return json({error:"You cannot add yourself as a friend."},400,origin);
    const pair=await env.DB.prepare("SELECT 1 FROM friendships WHERE (user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?)").bind(user.id,target.id,target.id,user.id).first();
    if(pair)return json({error:"You are already friends."},409,origin);
    const reverse=await env.DB.prepare("SELECT id FROM friend_requests WHERE sender_id=? AND receiver_id=? AND status='pending'").bind(target.id,user.id).first();
    if(reverse)return json({error:"This student has already sent you a request. Open Friend Requests to accept it.",requestId:reverse.id},409,origin);
    const pending=await env.DB.prepare("SELECT id FROM friend_requests WHERE sender_id=? AND receiver_id=? AND status='pending'").bind(user.id,target.id).first();
    if(pending)return json({error:"Your friend request is already pending."},409,origin);
    const requestId=id();await env.DB.prepare("INSERT INTO friend_requests(id,sender_id,receiver_id,status,created_at) VALUES(?,?,?,'pending',?)").bind(requestId,user.id,target.id,now()).run();
    return json({ok:true,id:requestId,status:"pending"},201,origin);
   }
   m=path.match(/^\/api\/friend-requests\/([\w-]+)$/);
   if(m&&req.method==="PATCH"){
    const b=await body(req),action=b.action;
    if(!["accept","decline"].includes(action))return json({error:"Choose accept or decline."},400,origin);
    const request=await env.DB.prepare("SELECT id,sender_id,receiver_id FROM friend_requests WHERE id=? AND receiver_id=? AND status='pending'").bind(m[1],user.id).first();
    if(!request)return json({error:"Friend request not found or already handled."},404,origin);
    if(action==="accept"){
      const a=request.sender_id<request.receiver_id?request.sender_id:request.receiver_id,z=request.sender_id<request.receiver_id?request.receiver_id:request.sender_id,stamp=now();
      await env.DB.batch([
       env.DB.prepare("INSERT OR IGNORE INTO friendships(user_a_id,user_b_id,created_at) VALUES(?,?,?)").bind(a,z,stamp),
       env.DB.prepare("UPDATE friend_requests SET status='accepted',responded_at=? WHERE id=? AND receiver_id=?").bind(stamp,request.id,user.id)
      ]);
    }else await env.DB.prepare("UPDATE friend_requests SET status='declined',responded_at=? WHERE id=? AND receiver_id=?").bind(now(),request.id,user.id).run();
    return json({ok:true,status:action==="accept"?"accepted":"declined"},200,origin);
   }
   m=path.match(/^\/api\/friends\/([a-z0-9_]{3,24})$/i);
   if(m&&req.method==="DELETE"){
    const target=await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(m[1]).first();
    if(!target)return json({error:"Student account not found."},404,origin);
    const a=user.id<target.id?user.id:target.id,z=user.id<target.id?target.id:user.id;
    await env.DB.prepare("DELETE FROM friendships WHERE user_a_id=? AND user_b_id=?").bind(a,z).run();
    return json({ok:true},200,origin);
   }
   if(path==="/api/profile/me"&&req.method==="PATCH"){
    const b=await body(req),row=await env.DB.prepare("SELECT profile_json FROM users WHERE id=?").bind(user.id).first();
    let profile={};try{profile=JSON.parse(row?.profile_json||"{}")}catch{}
    for(const key of ["bio","school","state","examGoal","subjects"]){if(b[key]!==undefined)profile[key]=clean(b[key],key==="bio"?240:key==="subjects"?180:120)}
    await env.DB.prepare("UPDATE users SET profile_json=? WHERE id=?").bind(JSON.stringify(profile),user.id).run();
    return json({ok:true,profile},200,origin);
   }
   if(path==="/api/follows"&&req.method==="GET"){
    const rows=await env.DB.prepare("SELECT u.name,u.username,u.role,u.created_at FROM user_follows f JOIN users u ON u.id=f.following_id WHERE f.follower_id=? ORDER BY f.created_at DESC LIMIT 100").bind(user.id).all();
    return json({following:rows.results},200,origin);
   }
   m=path.match(/^\/api\/follows\/([a-z0-9_]{3,24})$/i);
   if(m&&(req.method==="POST"||req.method==="DELETE")){
    const target=await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(m[1]).first();
    if(!target)return json({error:"Student account not found."},404,origin);
    if(target.id===user.id)return json({error:"You cannot follow yourself."},400,origin);
    if(req.method==="POST")await env.DB.prepare("INSERT OR IGNORE INTO user_follows(follower_id,following_id,created_at) VALUES(?,?,?)").bind(user.id,target.id,now()).run();
    else await env.DB.prepare("DELETE FROM user_follows WHERE follower_id=? AND following_id=?").bind(user.id,target.id).run();
    return json({following:req.method==="POST"},200,origin);
   }
   if(path==="/api/partners/me"&&req.method==="GET"){
    const row=await env.DB.prepare("SELECT id,organisation,partner_type,location,contact,website,notes,status,created_at FROM partner_applications WHERE user_id=? ORDER BY created_at DESC LIMIT 1").bind(user.id).first();
    return json({application:row||null},200,origin);
   }
   if(path==="/api/partners/apply"&&req.method==="POST"){
    const b=await body(req),organisation=clean(b.organisation,140),partnerType=["CBT Centre","Training Partner","Reseller Agent"].includes(b.partnerType)?b.partnerType:"CBT Centre",location=clean(b.location,140),contact=clean(b.contact,40),website=clean(b.website,240),notes=clean(b.notes,1500);
    if(organisation.length<2||location.length<2||contact.length<7)return json({error:"Enter your organisation, location and contact number."},400,origin);
    if(website&&!/^https:\/\//i.test(website))return json({error:"Website address must begin with https://"},400,origin);
    const existing=await env.DB.prepare("SELECT id,status FROM partner_applications WHERE user_id=? AND status IN ('pending','approved') LIMIT 1").bind(user.id).first();
    if(existing)return json({error:"You already have an application under review or an approved partner account."},409,origin);
    const pid=id();await env.DB.prepare("INSERT INTO partner_applications(id,user_id,organisation,partner_type,location,contact,website,notes,status,created_at) VALUES(?,?,?,?,?,?,?,?,'pending',?)").bind(pid,user.id,organisation,partnerType,location,contact,website,notes,now()).run();
    return json({ok:true,id:pid,status:"pending"},201,origin);
   }
   m=path.match(/^\/api\/students\/([a-z0-9_]{3,24})$/i);
   if(m&&req.method==="GET"){
    const target=await env.DB.prepare("SELECT id,name,username,role,created_at,profile_json FROM users WHERE username=? COLLATE NOCASE AND role='student'").bind(m[1]).first();if(!target)return json({error:"Student profile not found."},404,origin);
    const rows=await env.DB.prepare("SELECT id,exam_type,subject,score,total,created_at FROM exam_results WHERE user_id=? ORDER BY created_at DESC LIMIT 100").bind(target.id).all();let profile={};try{profile=JSON.parse(target.profile_json||"{}")}catch{}delete target.profile_json;
    const pair=await env.DB.prepare("SELECT 1 FROM friendships WHERE (user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?)").bind(user.id,target.id,target.id,user.id).first();
    const sent=await env.DB.prepare("SELECT id FROM friend_requests WHERE sender_id=? AND receiver_id=? AND status='pending'").bind(user.id,target.id).first();
    const received=await env.DB.prepare("SELECT id FROM friend_requests WHERE sender_id=? AND receiver_id=? AND status='pending'").bind(target.id,user.id).first();
    return json({user:{...target,school:clean(profile.school,120),state:clean(profile.state,60),bio:clean(profile.bio,240),examGoal:clean(profile.examGoal,100),subjects:clean(profile.subjects,180)},friendStatus:pair?"friends":sent?"request_sent":received?"request_received":"none",requestId:received?.id||sent?.id||null,results:rows.results},200,origin);
   }
   if(path==="/api/results"&&req.method==="POST"){
    const b=await body(req),examType=clean(b.examType,20).toUpperCase()||"CBT",subject=clean(b.subject,100),score=Number(b.score),total=Number(b.total),clientRef=clean(b.clientRef,300)||id();
    if(!subject||!Number.isInteger(score)||score<0||score>100||!Number.isInteger(total)||total<1||total>300||!["CBT","JAMB","WAEC","NECO"].includes(examType))return json({error:"Invalid exam result."},400,origin);
    const rid=id();await env.DB.prepare("INSERT OR IGNORE INTO exam_results(id,user_id,exam_type,subject,score,total,created_at,client_ref) VALUES(?,?,?,?,?,?,?,?)").bind(rid,user.id,examType,subject,score,total,now(),clientRef).run();return json({ok:true,id:rid},201,origin);
   }
   if(path==="/api/results/mine"&&req.method==="GET"){
    const rows=await env.DB.prepare("SELECT id,exam_type,subject,score,total,created_at FROM exam_results WHERE user_id=? ORDER BY created_at DESC LIMIT 200").bind(user.id).all();return json({results:rows.results},200,origin);
   }
   if(path==="/api/groups"&&req.method==="GET"){
    const rows=await env.DB.prepare("SELECT g.id,g.title,g.category,g.description,g.creator_id,g.created_at,u.name AS creator,COUNT(DISTINCT gm.user_id) AS member_count,MAX(CASE WHEN mine.user_id IS NULL THEN 0 ELSE 1 END) AS is_member FROM study_groups g JOIN users u ON u.id=g.creator_id LEFT JOIN group_members gm ON gm.group_id=g.id LEFT JOIN group_members mine ON mine.group_id=g.id AND mine.user_id=? GROUP BY g.id ORDER BY g.created_at DESC LIMIT 100").bind(user.id).all();
    return json({groups:rows.results},200,origin);
   }
   if(path==="/api/groups"&&req.method==="POST"){
    const b=await body(req),title=clean(b.title,70),category=clean(b.category,60),description=clean(b.description,300);
    if(title.length<3||!categories.includes(category))return json({error:"Enter a group name and choose a valid category."},400,origin);
    const gid=id(),cid=id(),stamp=now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO study_groups(id,title,category,description,creator_id,created_at) VALUES(?,?,?,?,?,?)").bind(gid,title,category,description,user.id,stamp),
      env.DB.prepare("INSERT INTO group_members(group_id,user_id,joined_at) VALUES(?,?,?)").bind(gid,user.id,stamp),
      env.DB.prepare("INSERT INTO conversations(id,kind,title,group_id,created_by,created_at) VALUES(?,'group',?,?,?,?)").bind(cid,title,gid,user.id,stamp),
      env.DB.prepare("INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?)").bind(cid,user.id)
    ]);
    return json({id:gid},201,origin);
   }
   m=path.match(/^\/api\/groups\/([\w-]+)$/);
   if(m&&req.method==="DELETE"){
    const gid=m[1],group=await env.DB.prepare("SELECT id,creator_id FROM study_groups WHERE id=?").bind(gid).first();
    if(!group)return json({error:"Study group not found."},404,origin);
    if(group.creator_id!==user.id)return json({error:"Only the group creator can permanently delete this group."},403,origin);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE group_id=?)").bind(gid),
      env.DB.prepare("DELETE FROM conversation_members WHERE conversation_id IN (SELECT id FROM conversations WHERE group_id=?)").bind(gid),
      env.DB.prepare("DELETE FROM conversations WHERE group_id=?").bind(gid),
      env.DB.prepare("DELETE FROM group_members WHERE group_id=?").bind(gid),
      env.DB.prepare("DELETE FROM study_groups WHERE id=?").bind(gid)
    ]);
    return json({ok:true,deleted:true},200,origin);
   }
   m=path.match(/^\/api\/groups\/([\w-]+)\/(join|leave|messages)$/);
   if(m){
    const gid=m[1],action=m[2],g=await env.DB.prepare("SELECT id FROM study_groups WHERE id=?").bind(gid).first();if(!g)return json({error:"Study group not found."},404,origin);
    if(action==="join"&&req.method==="POST"){await env.DB.prepare("INSERT OR IGNORE INTO group_members(group_id,user_id,joined_at) VALUES(?,?,?)").bind(gid,user.id,now()).run();await env.DB.prepare("INSERT OR IGNORE INTO conversation_members(conversation_id,user_id) SELECT id,? FROM conversations WHERE group_id=?").bind(user.id,gid).run();return json({ok:true},200,origin)}
    if(action==="leave"&&req.method==="POST"){await env.DB.prepare("DELETE FROM group_members WHERE group_id=? AND user_id=?").bind(gid,user.id).run();await env.DB.prepare("DELETE FROM conversation_members WHERE user_id=? AND conversation_id IN (SELECT id FROM conversations WHERE group_id=?)").bind(user.id,gid).run();return json({ok:true},200,origin)}
    if(action==="messages"&&(req.method==="GET"||req.method==="POST")){
      const member=await env.DB.prepare("SELECT 1 FROM group_members WHERE group_id=? AND user_id=?").bind(gid,user.id).first();if(!member)return json({error:"Join this study group to read or send messages."},403,origin);
      const conversation=await env.DB.prepare("SELECT id FROM conversations WHERE group_id=?").bind(gid).first();if(!conversation)return json({error:"Group chat is not available."},404,origin);
      if(req.method==="GET"){const rows=await env.DB.prepare("SELECT m.id,m.body,m.created_at,u.name,u.username FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=? ORDER BY m.created_at DESC LIMIT 100").bind(conversation.id).all();return json({messages:rows.results.reverse()},200,origin)}
      const b=await body(req),text=clean(b.body,2000);if(!text)return json({error:"Message cannot be empty."},400,origin);await env.DB.prepare("INSERT INTO messages(id,conversation_id,sender_id,body,created_at) VALUES(?,?,?,?,?)").bind(id(),conversation.id,user.id,text,now()).run();return json({ok:true},201,origin)
    }
   }
   if(path==="/api/conversations"&&req.method==="GET"){
    const rows=await env.DB.prepare("SELECT c.id,c.kind,c.title,c.group_id,COALESCE(g.title,other.name,c.title) AS display_title,(SELECT body FROM messages WHERE conversation_id=c.id ORDER BY created_at DESC LIMIT 1) AS last_message,(SELECT created_at FROM messages WHERE conversation_id=c.id ORDER BY created_at DESC LIMIT 1) AS last_at FROM conversation_members mine JOIN conversations c ON c.id=mine.conversation_id LEFT JOIN study_groups g ON g.id=c.group_id LEFT JOIN conversation_members peer ON peer.conversation_id=c.id AND peer.user_id<>? LEFT JOIN users other ON other.id=peer.user_id WHERE mine.user_id=? ORDER BY COALESCE(last_at,c.created_at) DESC LIMIT 100").bind(user.id,user.id).all();return json({conversations:rows.results},200,origin);
   }
   if(path==="/api/conversations/direct"&&req.method==="POST"){
    const b=await body(req),target=await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(clean(b.username,24)).first();if(!target)return json({error:"Student account not found."},404,origin);if(target.id===user.id)return json({error:"You cannot start a chat with yourself."},400,origin);
    let existing=await env.DB.prepare("SELECT c.id FROM conversations c JOIN conversation_members a ON a.conversation_id=c.id AND a.user_id=? JOIN conversation_members z ON z.conversation_id=c.id AND z.user_id=? WHERE c.kind='direct' LIMIT 1").bind(user.id,target.id).first();
    if(existing)return json({id:existing.id},200,origin);
    const cid=id(),stamp=now();await env.DB.batch([env.DB.prepare("INSERT INTO conversations(id,kind,title,created_by,created_at) VALUES(?,'direct','',?,?)").bind(cid,user.id,stamp),env.DB.prepare("INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?)").bind(cid,user.id),env.DB.prepare("INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?)").bind(cid,target.id)]);
    return json({id:cid},201,origin);
   }
   m=path.match(/^\/api\/conversations\/([\w-]+)\/messages$/);
   if(m&&(req.method==="GET"||req.method==="POST")){
    const cid=m[1],member=await env.DB.prepare("SELECT 1 FROM conversation_members WHERE conversation_id=? AND user_id=?").bind(cid,user.id).first();if(!member)return json({error:"Conversation not found."},404,origin);
    if(req.method==="GET"){const rows=await env.DB.prepare("SELECT m.id,m.body,m.created_at,u.name,u.username FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=? ORDER BY m.created_at DESC LIMIT 100").bind(cid).all();return json({messages:rows.results.reverse()},200,origin)}
    const b=await body(req),text=clean(b.body,2000);if(!text)return json({error:"Message cannot be empty."},400,origin);await env.DB.prepare("INSERT INTO messages(id,conversation_id,sender_id,body,created_at) VALUES(?,?,?,?,?)").bind(id(),cid,user.id,text,now()).run();return json({ok:true},201,origin);
   }
   if(path==="/api/gossip"&&req.method==="GET"){
    const rows=await env.DB.prepare("SELECT p.id,p.category,p.body,p.created_at,u.name,u.username,(SELECT COUNT(*) FROM gossip_comments c WHERE c.post_id=p.id) AS comments,(SELECT COUNT(*) FROM gossip_reactions r WHERE r.post_id=p.id) AS likes,EXISTS(SELECT 1 FROM gossip_reactions r WHERE r.post_id=p.id AND r.user_id=?) AS liked FROM gossip_posts p JOIN users u ON u.id=p.author_id WHERE p.status='published' ORDER BY p.created_at DESC LIMIT 80").bind(user.id).all();return json({posts:rows.results},200,origin);
   }
   if(path==="/api/gossip"&&req.method==="POST"){
    const b=await body(req),text=clean(b.body,1200),category=clean(b.category,40)||"Campus gist";
    if(text.length<8)return json({error:"Write at least 8 characters."},400,origin);
    if(/\b(address|phone number|password|bank details)\b/i.test(text))return json({error:"Do not publish private personal or account information."},400,origin);
    const pid=id();await env.DB.prepare("INSERT INTO gossip_posts(id,author_id,category,body,status,created_at) VALUES(?,?,?,?,'published',?)").bind(pid,user.id,category,text,now()).run();return json({id:pid},201,origin);
   }
   m=path.match(/^\/api\/gossip\/([\w-]+)\/(comments|react|report)$/);
   if(m){
    const pid=m[1],action=m[2],post=await env.DB.prepare("SELECT id FROM gossip_posts WHERE id=? AND status='published'").bind(pid).first();if(!post)return json({error:"Post not found."},404,origin);
    if(action==="comments"&&req.method==="GET"){const rows=await env.DB.prepare("SELECT c.id,c.body,c.created_at,u.name,u.username FROM gossip_comments c JOIN users u ON u.id=c.author_id WHERE c.post_id=? ORDER BY c.created_at ASC LIMIT 100").bind(pid).all();return json({comments:rows.results},200,origin)}
    if(action==="comments"&&req.method==="POST"){const b=await body(req),text=clean(b.body,800);if(text.length<2)return json({error:"Comment is too short."},400,origin);await env.DB.prepare("INSERT INTO gossip_comments(id,post_id,author_id,body,created_at) VALUES(?,?,?,?,?)").bind(id(),pid,user.id,text,now()).run();return json({ok:true},201,origin)}
    if(action==="react"&&req.method==="POST"){const old=await env.DB.prepare("SELECT 1 FROM gossip_reactions WHERE post_id=? AND user_id=?").bind(pid,user.id).first();if(old)await env.DB.prepare("DELETE FROM gossip_reactions WHERE post_id=? AND user_id=?").bind(pid,user.id).run();else await env.DB.prepare("INSERT INTO gossip_reactions(post_id,user_id,reaction,created_at) VALUES(?,?,'like',?)").bind(pid,user.id,now()).run();return json({liked:!old},200,origin)}
    if(action==="report"&&req.method==="POST"){const b=await body(req),reason=clean(b.reason,60)||"Other",details=clean(b.details,400);await env.DB.prepare("INSERT INTO content_reports(id,reporter_id,content_type,content_id,reason,details,created_at) VALUES(?,?,'post',?,?,?,?)").bind(id(),user.id,pid,reason,details,now()).run();return json({ok:true},201,origin)}
   }
   if(path==="/api/admin/questions"&&req.method==="GET"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const rows=await env.DB.prepare("SELECT q.*,u.name AS author FROM exam_questions q JOIN users u ON u.id=q.created_by ORDER BY q.created_at DESC LIMIT 300").all();
    return json({questions:rows.results},200,origin);
   }
   if(path==="/api/admin/questions"&&req.method==="POST"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const b=await body(req),exam=clean(b.examType,20).toUpperCase(),subject=clean(b.subject,100),question=clean(b.question,2500),options=[clean(b.optionA,500),clean(b.optionB,500),clean(b.optionC,500),clean(b.optionD,500)],correct=Number(b.correctOption),explanation=clean(b.explanation,2500),year=clean(b.sourceYear,10),published=b.published===true;
    if(!["JAMB","WAEC","NECO","GCE","IELTS","POST-UTME","CBT"].includes(exam)||subject.length<2||question.length<8||options.some(x=>x.length<1)||![0,1,2,3].includes(correct))return json({error:"Enter the exam, subject, question, all four options and correct answer."},400,origin);
    const qid=id();await env.DB.prepare("INSERT INTO exam_questions(id,exam_type,subject,question_text,option_a,option_b,option_c,option_d,correct_option,explanation,source_year,is_published,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(qid,exam,subject,question,...options,correct,explanation,year,published?1:0,user.id,now()).run();
    return json({ok:true,id:qid},201,origin);
   }
   m=path.match(/^\/api\/admin\/questions\/([\w-]+)$/);
   if(m&&req.method==="PATCH"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const b=await body(req);if(typeof b.published!=="boolean")return json({error:"Choose whether the question should be published."},400,origin);
    await env.DB.prepare("UPDATE exam_questions SET is_published=?,updated_at=? WHERE id=?").bind(b.published?1:0,now(),m[1]).run();return json({ok:true},200,origin);
   }
   if(m&&req.method==="DELETE"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    await env.DB.prepare("DELETE FROM exam_questions WHERE id=?").bind(m[1]).run();return json({ok:true},200,origin);
   }
   if(path==="/api/admin/partner-applications"&&req.method==="GET"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const rows=await env.DB.prepare("SELECT p.*,u.name AS applicant,u.email AS applicant_email,u.username FROM partner_applications p JOIN users u ON u.id=p.user_id WHERE p.status='pending' ORDER BY p.created_at ASC LIMIT 100").all();
    return json({applications:rows.results},200,origin);
   }
   m=path.match(/^\/api\/admin\/partner-applications\/([\w-]+)$/);
   if(m&&req.method==="PATCH"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const b=await body(req),status=["approved","rejected"].includes(b.status)?b.status:null;if(!status)return json({error:"Choose approved or rejected."},400,origin);
    await env.DB.prepare("UPDATE partner_applications SET status=?,reviewed_at=? WHERE id=? AND status='pending'").bind(status,now(),m[1]).run();
    return json({ok:true},200,origin);
   }
   if(path==="/api/admin/reports"&&req.method==="GET"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const rows=await env.DB.prepare("SELECT r.*,u.name AS reporter FROM content_reports r JOIN users u ON u.id=r.reporter_id WHERE r.status='open' ORDER BY r.created_at ASC LIMIT 100").all();return json({reports:rows.results},200,origin);
   }
   if(path.startsWith("/api/admin/gossip/")&&req.method==="DELETE"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const pid=path.split("/").pop();await env.DB.prepare("UPDATE gossip_posts SET status='removed' WHERE id=?").bind(pid).run();return json({ok:true},200,origin);
   }
   if(path==="/api/scholarship-submissions"&&req.method==="GET"){
    const rows=await env.DB.prepare("SELECT s.id,s.title,s.sponsor,s.country,s.deadline,s.url,s.details,s.created_at,u.name AS submitter FROM scholarship_submissions s JOIN users u ON u.id=s.submitter_id WHERE s.status='approved' ORDER BY s.created_at DESC LIMIT 100").all();return json({submissions:rows.results},200,origin);
   }
   if(path==="/api/scholarship-submissions"&&req.method==="POST"){
    const b=await body(req),title=clean(b.title,180),sponsor=clean(b.sponsor,140),country=clean(b.country,80),deadline=clean(b.deadline,20),urlValue=clean(b.url,500),details=clean(b.details,3000);
    if(title.length<4||sponsor.length<2||country.length<2)return json({error:"Enter the opportunity title, provider and country."},400,origin);
    if(urlValue&&!/^https:\/\//i.test(urlValue))return json({error:"Use a secure https:// official opportunity URL."},400,origin);
    await env.DB.prepare("INSERT INTO scholarship_submissions(id,submitter_id,title,sponsor,country,deadline,url,details,status,created_at) VALUES(?,?,?,?,?,?,?,?,'pending',?)").bind(id(),user.id,title,sponsor,country,deadline,urlValue,details,now()).run();
    return json({ok:true,message:"Your suggestion has been sent to the review queue."},201,origin);
   }
   if(path==="/api/admin/scholarship-submissions"&&req.method==="GET"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const rows=await env.DB.prepare("SELECT s.*,u.name AS submitter,u.email AS submitter_email FROM scholarship_submissions s JOIN users u ON u.id=s.submitter_id WHERE s.status='pending' ORDER BY s.created_at ASC LIMIT 100").all();return json({submissions:rows.results},200,origin);
   }
   m=path.match(/^\/api\/admin\/reports\/([\w-]+)$/);
   if(m&&req.method==="PATCH"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const b=await body(req),status=["reviewing","resolved","dismissed"].includes(b.status)?b.status:null;if(!status)return json({error:"Choose a valid report status."},400,origin);
    await env.DB.prepare("UPDATE content_reports SET status=? WHERE id=?").bind(status,m[1]).run();
    await env.DB.prepare("INSERT INTO moderation_actions(id,admin_id,report_id,action,notes,created_at) VALUES(?,?,?,?,?,?)").bind(id(),user.id,m[1],status,clean(b.notes,300),now()).run();
    return json({ok:true},200,origin);
   }
   m=path.match(/^\/api\/admin\/scholarship-submissions\/([\w-]+)$/);
   if(m&&req.method==="PATCH"){
    const admins=(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim());if(user.role!=="admin"&&!admins.includes(user.email.toLowerCase()))return json({error:"Administrator access required."},403,origin);
    const b=await body(req),status=["approved","rejected"].includes(b.status)?b.status:null;if(!status)return json({error:"Choose approved or rejected."},400,origin);
    await env.DB.prepare("UPDATE scholarship_submissions SET status=?,reviewed_at=?,reviewed_by=? WHERE id=? AND status='pending'").bind(status,now(),user.id,m[1]).run();return json({ok:true},200,origin);
   }

   // Separate tutor/admin community, moderation queue, site publishing and performance.
   const adminAllowed=user.role==="admin"||(env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim()).includes(user.email.toLowerCase());
   if(path==="/api/store/listings"&&req.method==="POST"){
    if(!["student","tutor"].includes(user.role))return json({error:"Sign in as a student or tutor to submit a store listing."},403,origin);
    const b=await body(req),title=clean(b.title,180),content=clean(b.body,3000),price=Number(b.price);
    if(title.length<3||content.length<10||!Number.isFinite(price)||price<=0)return json({error:"Enter a product name, description and valid price."},400,origin);
    const pid=id();await env.DB.prepare("INSERT INTO content_posts(id,post_type,title,body,price,status,author_id,created_at) VALUES(?,'store',?,?,?,'pending',?,?)").bind(pid,title,content,price,user.id,now()).run();
    return json({ok:true,id:pid,status:"pending"},201,origin);
   }
   if(path==="/api/content"&&req.method==="GET"){
    const type=clean(url.searchParams.get("type")||"blog",40);
    const rows=await env.DB.prepare("SELECT p.id,p.post_type,p.title,p.body,p.price,p.created_at,u.name AS author FROM content_posts p JOIN users u ON u.id=p.author_id WHERE p.post_type=? AND p.status='published' ORDER BY p.created_at DESC LIMIT 100").bind(type).all();
    return json({posts:rows.results},200,origin);
   }
   if(path==="/api/admin/content"&&req.method==="GET"){
    if(!adminAllowed)return json({error:"Administrator access required."},403,origin);
    const status=clean(url.searchParams.get("status")||"pending",20);
    const rows=await env.DB.prepare("SELECT p.*,u.name AS author,u.username FROM content_posts p JOIN users u ON u.id=p.author_id WHERE p.status=? ORDER BY p.created_at DESC LIMIT 200").bind(status).all();
    return json({posts:rows.results},200,origin);
   }
   if(path==="/api/admin/content"&&req.method==="POST"){
    if(!adminAllowed)return json({error:"Administrator access required."},403,origin);
    const b=await body(req),type=clean(b.type,40),title=clean(b.title,180),content=clean(b.body,10000),price=Number(b.price)||0;
    if(!["blog","education-news","store","announcement","tutor-community"].includes(type)||title.length<3||content.length<10)return json({error:"Choose a content type and enter a title and content."},400,origin);
    const pid=id();await env.DB.prepare("INSERT INTO content_posts(id,post_type,title,body,price,status,author_id,reviewed_by,created_at,reviewed_at) VALUES(?,?,?,?,?,'published',?,?,?,?)").bind(pid,type,title,content,price,user.id,user.id,now(),now()).run();
    return json({ok:true,id:pid},201,origin);
   }
   m=path.match(/^\/api\/admin\/content\/([\w-]+)$/);
   if(m&&req.method==="PATCH"){
    if(!adminAllowed)return json({error:"Administrator access required."},403,origin);
    const b=await body(req),status=b.status===undefined?null:(["published","rejected","removed"].includes(b.status)?b.status:null),title=b.title===undefined?null:clean(b.title,180),content=b.body===undefined?null:clean(b.body,10000),price=b.price===undefined?null:Number(b.price);
    if(b.status!==undefined&&!status)return json({error:"Choose published, rejected or removed."},400,origin);
    if((title!==null&&title.length<3)||(content!==null&&content.length<10)||(price!==null&&(!Number.isFinite(price)||price<0)))return json({error:"Invalid content changes."},400,origin);
    await env.DB.prepare("UPDATE content_posts SET title=COALESCE(?,title),body=COALESCE(?,body),price=COALESCE(?,price),status=COALESCE(?,status),reviewed_by=?,reviewed_at=? WHERE id=?").bind(title,content,price,status,user.id,now(),m[1]).run();
    return json({ok:true},200,origin);
   }
   if(path==="/api/tutor-community/posts"&&req.method==="GET"){
    if(!["tutor","admin"].includes(user.role))return json({error:"Tutor community access only."},403,origin);
    const rows=await env.DB.prepare("SELECT p.id,p.title,p.body,p.status,p.created_at,u.name AS author FROM content_posts p JOIN users u ON u.id=p.author_id WHERE p.post_type='tutor-community' AND (p.status='published' OR p.author_id=?) ORDER BY p.created_at DESC LIMIT 100").bind(user.id).all();
    return json({posts:rows.results},200,origin);
   }
   if(path==="/api/tutor-community/posts"&&req.method==="POST"){
    if(!["tutor","admin"].includes(user.role))return json({error:"Tutor community access only."},403,origin);
    const b=await body(req),title=clean(b.title,180),content=clean(b.body,5000);
    if(title.length<3||content.length<10)return json({error:"Enter a title and a longer message."},400,origin);
    const pid=id(),status=user.role==="admin"?"published":"pending";
    await env.DB.prepare("INSERT INTO content_posts(id,post_type,title,body,price,status,author_id,created_at) VALUES(?,'tutor-community',?,?,0,?,?,?)").bind(pid,title,content,status,user.id,now()).run();
    return json({ok:true,id:pid,status},201,origin);
   }
   if(path==="/api/tutor/students"&&req.method==="GET"){
    if(!["tutor","admin"].includes(user.role))return json({error:"Tutor access required."},403,origin);
    const rows=await env.DB.prepare("SELECT u.id,u.name,u.username,COUNT(r.id) AS exams,ROUND(AVG(CASE WHEN r.total>0 THEN 100.0*r.score/r.total END),1) AS average_score,MAX(r.created_at) AS last_activity FROM tutor_students ts JOIN users u ON u.id=ts.student_id LEFT JOIN exam_results r ON r.user_id=u.id WHERE ts.tutor_id=? GROUP BY u.id ORDER BY u.name").bind(user.id).all();
    return json({students:rows.results},200,origin);
   }
   if(path==="/api/tutor/students"&&req.method==="POST"){
    if(!["tutor","admin"].includes(user.role))return json({error:"Tutor access required."},403,origin);
    const b=await body(req),username=clean(b.username,60);
    const student=await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE AND role='student'").bind(username).first();
    if(!student)return json({error:"Student username not found."},404,origin);
    await env.DB.prepare("INSERT OR IGNORE INTO tutor_students(tutor_id,student_id,created_at) VALUES(?,?,?)").bind(user.id,student.id,now()).run();
    return json({ok:true},201,origin);
   }
   if(path==="/api/tutor/overview"&&req.method==="GET"){
    if(!["tutor","admin"].includes(user.role))return json({error:"Tutor access required."},403,origin);
    const students=await env.DB.prepare("SELECT COUNT(*) AS count FROM tutor_students WHERE tutor_id=?").bind(user.id).first();
    const reviews=await env.DB.prepare("SELECT COUNT(*) AS count,ROUND(AVG(rating),1) AS average FROM tutor_reviews WHERE tutor_id=?").bind(user.id).first();
    const results=await env.DB.prepare("SELECT u.name AS student,r.subject,r.score,r.total,r.created_at FROM tutor_students ts JOIN users u ON u.id=ts.student_id JOIN exam_results r ON r.user_id=u.id WHERE ts.tutor_id=? ORDER BY r.created_at DESC LIMIT 40").bind(user.id).all();
    const feedback=await env.DB.prepare("SELECT r.rating,r.review,r.created_at,u.name AS student FROM tutor_reviews r JOIN users u ON u.id=r.student_id WHERE r.tutor_id=? ORDER BY r.created_at DESC LIMIT 30").bind(user.id).all();
    return json({studentCount:students?.count||0,rating:reviews?.average||0,reviewCount:reviews?.count||0,results:results.results,reviews:feedback.results},200,origin);
   }
   if(path==="/api/tutors"&&req.method==="GET"){
    const rows=await env.DB.prepare("SELECT u.id,u.name,u.username,COUNT(r.id) AS review_count,ROUND(AVG(r.rating),1) AS rating FROM users u LEFT JOIN tutor_reviews r ON r.tutor_id=u.id WHERE u.role='tutor' GROUP BY u.id ORDER BY rating DESC,u.name LIMIT 100").all();
    return json({tutors:rows.results},200,origin);
   }
   m=path.match(/^\/api\/tutors\/([\w-]+)\/reviews$/);
   if(m&&req.method==="GET"){
    const rows=await env.DB.prepare("SELECT r.rating,r.review,r.created_at,u.name AS student FROM tutor_reviews r JOIN users u ON u.id=r.student_id WHERE r.tutor_id=? ORDER BY r.created_at DESC LIMIT 100").bind(m[1]).all();
    return json({reviews:rows.results},200,origin);
   }
   if(m&&req.method==="POST"){
    if(user.role!=="student")return json({error:"Only students can rate tutors."},403,origin);
    const b=await body(req),rating=Number(b.rating),review=clean(b.review,1000);
    const tutor=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='tutor'").bind(m[1]).first();
    if(!tutor||![1,2,3,4,5].includes(rating))return json({error:"Choose a valid tutor and a rating from 1 to 5."},400,origin);
    await env.DB.prepare("INSERT INTO tutor_reviews(id,tutor_id,student_id,rating,review,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(tutor_id,student_id) DO UPDATE SET rating=excluded.rating,review=excluded.review,created_at=excluded.created_at").bind(id(),m[1],user.id,rating,review,now()).run();
    return json({ok:true},201,origin);
   }
   return json({error:"Route not found."},404,origin);
  }catch(e){console.error("Bojii community API failure", {path:new URL(req.url).pathname, message:String(e)});return json({error:"Community service error.",detail:String(e)},500,origin)}
 }
};
