// Shared Bojii School navigation: persistent sidebar on desktop and compact icon links on mobile.
(()=> {
 document.querySelectorAll('.bs-menu-toggle,.bs-nav').forEach(el=>el.remove());
 document.body.classList.add('boji-has-shared-sidebar');
 const homeSidebar=document.getElementById('mainSidebar');if(homeSidebar)homeSidebar.remove();
 if(document.getElementById('bojiSharedSidebar'))return;
 const links=[
  {icon:'⌂',label:'Home',href:'app.html#home'},
  {icon:'▣',label:'Exams',href:'cbt.html',children:[['◉','CBT Practice','cbt.html'],['◷','Mock Examination','cbt.html'],['▤','Test by Subject','past-questions.html']]},
  {icon:'▤',label:'Past Questions',href:'past-questions.html',children:[['J','JAMB','past-questions.html?exam=JAMB'],['W','WAEC','past-questions.html?exam=WAEC'],['N','NECO','past-questions.html?exam=NECO'],['P','Post-UTME','past-questions.html?exam=Post-UTME']]},
  {icon:'▶',label:'Learn',href:'video-lessons.html',children:[['▶','Video Lessons','video-lessons.html'],['▧','Study Materials','study-materials.html'],['✦','BOJIIT AI','bojiit.html']]},
  {icon:'☆',label:'Scholarships',href:'scholarships.html'},
  {icon:'♧',label:'Our Team',href:'team.html'},
  {icon:'ⓘ',label:'About Bojii School',href:'about.html'},
  {icon:'♛',label:'Leaderboard',href:'leaderboard.html'},
  {icon:'♙',label:'Find Friends',href:'connect.html'},
  {icon:'♧',label:'Study Groups',href:'community-hub.html#groups'},
  {icon:'✉',label:'Student Chats',href:'community-hub.html#chats'},
  {icon:'✎',label:'Gists & Gossip',href:'community-hub.html#gossip'},
  {icon:'▦',label:'Events',href:'events.html'},
    {icon:'🗞',label:'Education News',href:'education-news.html'},
  {icon:'▣',label:'Marketplace',href:'marketplace.html'}
 ];
 const aside=document.createElement('aside');aside.id='bojiSharedSidebar';aside.className='boji-shared-sidebar';
 const brand=document.createElement('a');brand.className='boji-side-brand';brand.href='app.html#home';brand.innerHTML='<img src="assets/bojiischool-logo.svg" alt=""><span>BOJII SCHOOL<small>LEARN · PRACTISE · EXCEL</small></span>';aside.append(brand);
 const nav=document.createElement('nav');nav.setAttribute('aria-label','Main navigation');
 links.forEach(item=>{
  const group=document.createElement('div');group.className='boji-side-item';
  if(item.children){
   const details=document.createElement('details');details.className='boji-side-details';
   const summary=document.createElement('summary');summary.innerHTML='<span class="boji-side-icon">'+item.icon+'</span><span>'+item.label+'</span><span class="boji-side-chevron">⌄</span>';details.append(summary);
   const sub=document.createElement('div');sub.className='boji-side-sub';
   item.children.forEach(child=>{const a=document.createElement('a');a.href=child[2];a.innerHTML='<span>'+child[0]+'</span>'+child[1];sub.append(a)});
   details.append(sub);group.append(details);
  }else{const a=document.createElement('a');a.href=item.href;a.className='boji-side-link';a.innerHTML='<span class="boji-side-icon">'+item.icon+'</span><span>'+item.label+'</span>';group.append(a)}
  nav.append(group);
 });
 aside.append(nav);document.body.append(aside);
 const style=document.createElement('style');style.textContent=`
 #bojiSharedSidebar{position:fixed;z-index:75;left:0;top:0;bottom:0;width:238px;padding:18px 13px;background:#fff;border-right:1px solid #e5ebf5;box-shadow:8px 0 28px #09285e0a;overflow-y:auto;font:600 13px 'DM Sans',sans-serif;color:#16366f}
 .boji-side-brand{display:flex;align-items:center;gap:10px;padding:4px 8px 19px;margin-bottom:12px;border-bottom:1px solid #e9eef7;text-decoration:none;color:#09285e;font-weight:900;font-size:14px}
 .boji-side-brand img{width:42px;height:42px;object-fit:contain}.boji-side-brand small{display:block;font-size:8px;letter-spacing:1px;color:#71809a;margin-top:3px}
 #bojiSharedSidebar nav{display:grid;gap:4px}.boji-side-link,.boji-side-details summary{display:flex;align-items:center;gap:11px;min-height:40px;padding:9px 10px;border-radius:10px;color:#253e68;text-decoration:none;cursor:pointer;list-style:none}
 .boji-side-link:hover,.boji-side-details summary:hover,.boji-side-sub a:hover{background:#edf3ff;color:#075be8}.boji-side-icon{width:22px;height:22px;display:grid;place-items:center;border-radius:7px;background:#edf3ff;color:#075be8;font-size:14px;font-weight:900;flex:none}
 .boji-side-details summary::-webkit-details-marker{display:none}.boji-side-chevron{margin-left:auto;color:#8a98ad}.boji-side-details[open] .boji-side-chevron{transform:rotate(180deg)}
 .boji-side-sub{margin:2px 0 5px 34px;padding-left:10px;border-left:1px solid #dce6f7;display:grid;gap:2px}.boji-side-sub a{display:flex;align-items:center;gap:8px;padding:8px;border-radius:8px;text-decoration:none;color:#64748b;font-size:12px}.boji-side-sub a span{width:19px;height:19px;border-radius:6px;background:#f1f5fb;display:grid;place-items:center;font-size:10px;font-weight:900}
 body.bs-body .bs-wrap,body.bs-body .bs-footer{box-sizing:border-box;margin-left:238px!important;width:calc(100% - 238px)!important;max-width:none!important}
 body.bs-body .bs-header{box-sizing:border-box;margin-left:238px!important;width:calc(100% - 238px)!important}
 body.boji-has-shared-sidebar:not(.bs-body) .top,body.boji-has-shared-sidebar:not(.bs-body) .shell,body.boji-has-shared-sidebar:not(.bs-body) .footer{box-sizing:border-box;margin-left:238px!important;width:calc(100% - 238px)!important}
 body.boji-has-shared-sidebar:not(.bs-body) .shell{max-width:none!important}
 body.boji-has-shared-sidebar:not(.bs-body) .layout{grid-template-columns:minmax(0,1fr)!important}
 body.boji-has-shared-sidebar:not(.bs-body) .footer{padding-left:24px}
 @media(max-width:760px){#bojiSharedSidebar{top:auto;right:0;bottom:0;width:100%;height:68px;padding:5px 7px;border-right:0;border-top:1px solid #dfe7f3;box-shadow:0 -6px 24px #09285e14;overflow-x:auto;overflow-y:hidden}#bojiSharedSidebar .boji-side-brand{display:none}#bojiSharedSidebar nav{display:flex;gap:5px;width:max-content;min-width:100%;align-items:center}.boji-side-item{min-width:64px}.boji-side-link,.boji-side-details summary{min-height:54px;flex-direction:column;justify-content:center;gap:3px;padding:5px 7px;font-size:9px;white-space:nowrap}.boji-side-icon{width:23px;height:23px}.boji-side-chevron{display:none}.boji-side-details{position:relative}.boji-side-details[open] .boji-side-sub{position:absolute;bottom:60px;left:0;min-width:155px;margin:0;padding:7px;background:#fff;border:1px solid #dfe7f3;border-radius:12px;box-shadow:0 8px 28px #09285e22}.boji-side-sub a{font-size:11px;padding:9px}body.bs-body .bs-wrap,body.bs-body .bs-footer,body.bs-body .bs-header,body.boji-has-shared-sidebar:not(.bs-body) .top,body.boji-has-shared-sidebar:not(.bs-body) .shell,body.boji-has-shared-sidebar:not(.bs-body) .footer{margin-left:0!important;width:100%!important}body.bs-body,body.boji-has-shared-sidebar:not(.bs-body){padding-bottom:72px}}
 `;document.head.append(style);
})();


