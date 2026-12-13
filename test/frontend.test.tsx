import {after, afterEach, beforeEach, test} from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import {JSDOM} from 'jsdom';
import type {Root} from 'react-dom/client';
import {MemoryRouter, useLocation} from 'react-router-dom';
import {HwcContext, type HwcState} from '../src/state/HwcContext';
import type {Bootstrap, Chat, Media, Post} from '../src/lib/types';
import {PostComposer} from '../src/features/feed/PostComposer';
import {PostCard} from '../src/features/feed/PostCard';
import {MediaGallery} from '../src/components/MediaGallery';
import {UnreadChats} from '../src/components/UnreadChats';
import {FeedSidebar} from '../src/components/FeedSidebar';
import {InviteForm} from '../src/components/InviteForm';

// Component unit tests only: no desktop automation, real accounts or network.
const dom = new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost:4173/'});
const savedFetch = globalThis.fetch;
const savedCreateObjectURL = URL.createObjectURL;
const savedRevokeObjectURL = URL.revokeObjectURL;
for (const [name,value] of Object.entries({window:dom.window,document:dom.window.document,navigator:dom.window.navigator,HTMLElement:dom.window.HTMLElement,HTMLInputElement:dom.window.HTMLInputElement,HTMLSelectElement:dom.window.HTMLSelectElement,HTMLTextAreaElement:dom.window.HTMLTextAreaElement,Event:dom.window.Event,CustomEvent:dom.window.CustomEvent,location:dom.window.location,IS_REACT_ACT_ENVIRONMENT:true})) {
  Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
}
// JSDOM does not implement native modal dialogs. These stubs only model open/close state.
Object.defineProperty(dom.window.HTMLDialogElement.prototype,'showModal',{configurable:true,writable:true,value:function(this:HTMLDialogElement){this.open=true;}});
Object.defineProperty(dom.window.HTMLDialogElement.prototype,'close',{configurable:true,writable:true,value:function(this:HTMLDialogElement){this.open=false;}});
// Load React DOM after the simulated DOM exists so event capability checks are accurate.
const {createRoot} = await import('react-dom/client');
const {act} = React;
let root:Root;
let container:HTMLDivElement;
let objectUrlSequence = 0;

function fixture():Bootstrap {
  const notifications = {messages:true,groupActivity:true,conversations:true,comments:true,reactions:true,connections:true};
  return {
    user:{id:'self',name:'Test Person',avatar:'TP',color:'purple',bio:'A test account.',photo:null,profileVisibility:'connections',email:'test@example.invalid',age:30,adultVerified:false,adultOptIn:false,adultEnabled:false},
    contacts:[{id:'family-person',name:'Leo',avatar:'L',color:'green',bio:'',photo:null,profileVisibility:'connections',category:'Family'},{id:'friend-person',name:'Mia',avatar:'M',color:'purple',bio:'',photo:null,profileVisibility:'connections',category:'Friends'}],
    groups:[],chats:[],posts:[],blocked:[],preferences:{theme:'system',adultOptIn:false,notifications},notifications:[],unreadNotifications:0,feedNextCursor:null,
  };
}
function postFixture(data:Bootstrap,overrides:Partial<Post>={}):Post {
  return {id:'test-post',author:data.user,body:'A little hello.',audience:{type:'connections'},adult:0,media:null,mediaItems:[],created:'2026-10-15T10:00:00.000Z',likes:0,liked:false,comments:[],poll:null,threadId:null,editedAt:null,canEdit:true,canDelete:true,...overrides};
}
function chatFixture(data:Bootstrap,overrides:Partial<Chat>={}):Chat {
  return {id:'private-chat',title:'A private hello',kind:'private',group_id:null,source_type:null,source_id:null,adult:0,created:'2026-10-15T10:00:00.000Z',avatar:'M',color:'purple',memberCount:2,members:[data.user,data.contacts[1]],latest:null,photo:null,description:'',ownerId:null,role:null,memberRoles:[],unreadCount:3,readAt:null,notificationMuted:false,...overrides};
}
function CurrentRoute() {
  const location=useLocation();
  return <output aria-label="Current route">{location.pathname}{location.search}</output>;
}
function json(value:unknown,status=200):Response {
  return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
}
function pathOf(input:RequestInfo|URL):string {
  return typeof input==='string'?input:input instanceof URL?input.toString():input.url;
}
function deferred<T>() {
  let resolve!:(value:T)=>void;
  let reject!:(reason?:unknown)=>void;
  const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
async function settle() {
  await act(async()=>{await new Promise<void>(resolve=>setTimeout(resolve,0));});
}
async function render(node:React.ReactNode,overrides:Partial<HwcState>={},initialEntries:string[]=['/']) {
  const toasts:string[]=[];
  let closeCalls=0;
  const state:HwcState={data:fixture(),refresh:async()=>{},toast:message=>toasts.push(message),open:()=>{},close:()=>{closeCalls++;},online:true,revision:0,logout:async()=>{},...overrides};
  await act(async()=>{root.render(<MemoryRouter initialEntries={initialEntries}><HwcContext.Provider value={state}>{node}</HwcContext.Provider></MemoryRouter>);});
  return {state,toasts,get closeCalls(){return closeCalls;}};
}
async function change(input:HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement,value:string) {
  const prototype=input instanceof dom.window.HTMLSelectElement?dom.window.HTMLSelectElement.prototype:input instanceof dom.window.HTMLTextAreaElement?dom.window.HTMLTextAreaElement.prototype:dom.window.HTMLInputElement.prototype;
  const setter=Object.getOwnPropertyDescriptor(prototype,'value')?.set;
  assert.ok(setter,'Native value setter exists');
  await act(async()=>{setter.call(input,value);input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
}
async function submit() {
  const form=container.querySelector('form');assert.ok(form);
  await act(async()=>{form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));});
  await settle();
}
function labeledSelect(label:string):HTMLSelectElement {
  const field=[...container.querySelectorAll('label')].find(element=>element.querySelector('span')?.textContent===label);
  const select=field?.querySelector('select');assert.ok(select,`Select ${label} exists`);return select;
}

beforeEach(()=>{
  document.body.innerHTML='<div id="test-root"></div>';
  container=document.getElementById('test-root') as HTMLDivElement;
  root=createRoot(container);
  URL.createObjectURL=()=>`blob:hwc-component-test-${++objectUrlSequence}`;
  URL.revokeObjectURL=()=>{};
  globalThis.fetch=async(input)=>{throw new Error(`Unexpected test request: ${pathOf(input)}`);};
});
afterEach(async()=>{await act(async()=>{root.unmount();});document.body.innerHTML='';globalThis.fetch=savedFetch;});
after(()=>{URL.createObjectURL=savedCreateObjectURL;URL.revokeObjectURL=savedRevokeObjectURL;dom.window.close();});

test('a media-only post can keep a blank caption when edited',async()=>{
  const data=fixture();
  const media:Media={id:'photo-id',mime:'image/png',url:'/media/photo-id'};
  const calls:{path:string;body:unknown}[]=[];
  globalThis.fetch=async(input,options)=>{calls.push({path:pathOf(input),body:JSON.parse(String(options?.body||'{}'))});return json({ok:true});};
  const harness=await render(<PostComposer post={postFixture(data,{body:'',media,mediaItems:[media]})}/>,{data});
  await submit();
  assert.deepEqual(calls,[{path:'/api/posts/test-post/edit',body:{body:''}}]);
  assert.equal(harness.closeCalls,1);
  assert.equal(container.querySelector('[role="alert"]'),null);
});

test('uploading freezes audience, rating and other form controls to the submitted audience',async()=>{
  const upload=deferred<Response>();
  let postBody:Record<string,unknown>|undefined;
  globalThis.fetch=async(input,options)=>{
    if(pathOf(input).startsWith('/api/media'))return upload.promise;
    if(pathOf(input)==='/api/posts'){postBody=JSON.parse(String(options?.body));return json({id:'new-post'});}
    throw new Error('Unexpected request');
  };
  await render(<PostComposer/>);
  const textarea=container.querySelector('textarea');assert.ok(textarea);await change(textarea,'A private photo.');
  const audience=labeledSelect('Who’s this moment for?');await change(audience,'self');
  const input=container.querySelector('input[type="file"]');assert.ok(input);
  const file=new dom.window.File(['test image bytes'],'photo.png',{type:'image/png'});
  await act(async()=>{Object.defineProperty(input,'files',{configurable:true,value:[file]});input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
  await submit();
  const fieldset=container.querySelector('fieldset');assert.ok(fieldset);assert.equal(fieldset.disabled,true);
  assert.ok(audience.matches(':disabled'),'Audience is disabled through the fieldset');
  assert.ok(labeledSelect('Content rating').matches(':disabled'),'Rating is disabled through the fieldset');
  assert.ok(textarea.matches(':disabled'),'Text cannot change after submission');
  const status=container.querySelector('[role="status"]');assert.match(status?.textContent||'',/Only me/);
  await act(async()=>{upload.resolve(json({id:'uploaded-photo',mime:'image/png',url:'/media/uploaded-photo'}));});
  await settle();
  assert.deepEqual(postBody?.audience,{type:'self'});
});

test('a committed post is not resubmitted when refreshing the feed fails',async()=>{
  let posts=0;
  globalThis.fetch=async(input)=>{assert.equal(pathOf(input),'/api/posts');posts++;return json({id:'saved-post'});};
  const harness=await render(<PostComposer/>,{refresh:async()=>{throw new Error('Simulated refresh failure');}});
  const textarea=container.querySelector('textarea');assert.ok(textarea);await change(textarea,'Saved once.');
  await submit();await settle();
  assert.equal(posts,1);assert.equal(harness.closeCalls,1);
  assert.ok(harness.toasts.some(message=>/saved/i.test(message)&&/refresh/i.test(message)),'The feedback distinguishes a saved post from a failed refetch');
  assert.equal(container.querySelector('[role="alert"]'),null,'A committed write is not shown as a publish error');
  const publish=[...container.querySelectorAll('button')].find(button=>/Share moment/.test(button.textContent||''));assert.ok(publish);assert.equal(publish.disabled,true);
  await submit();assert.equal(posts,1,'Even a programmatic second submit cannot create a duplicate');
});

test('PostCard renders raw user text as text rather than executable markup',async()=>{
  const data=fixture();
  const raw='<img src=x onerror="alert(1)"> & family <script>alert(1)</script>';
  await render(<PostCard post={postFixture(data,{body:raw})}/>,{data});
  const body=container.querySelector('.post-body');assert.ok(body);assert.equal(body.textContent,raw);
  assert.equal(body.querySelector('img,script'),null);
  assert.match(body.innerHTML,/&lt;img/);
});

test('unverified accounts cannot select adult content in the composer',async()=>{
  await render(<PostComposer/>);
  const rating=labeledSelect('Content rating');
  const option=rating.querySelector<HTMLOptionElement>('option[value="adult"]');assert.ok(option);assert.equal(option.disabled,true);assert.equal(rating.value,'all');
});

test('adult audience preview does not imply that unknown-age connections can see restricted posts',async()=>{
  const data=fixture();data.user={...data.user,adultVerified:true,adultOptIn:true,adultEnabled:true};data.preferences.adultOptIn=true;
  await render(<PostComposer/>,{data});
  await change(labeledSelect('Content rating'),'adult');
  const preview=container.querySelector('.audience-preview');assert.ok(preview);
  assert.match(preview.textContent||'',/Eligible opted-in adults/);
  assert.match(preview.textContent||'',/Minors and unverified accounts cannot see this/);
  assert.doesNotMatch(preview.textContent||'',/2 connected people|Leo|Mia/,'Public Person records do not establish age eligibility');
});

test('an open media viewer removes its selected image when that media is revoked',async()=>{
  const media:Media={id:'revocable-photo',mime:'image/png',url:'/media/revocable-photo'};
  const harness=await render(<MediaGallery media={[media]}/>);
  const open=container.querySelector<HTMLButtonElement>('button[aria-label="Open photo 1"]');assert.ok(open);
  await act(async()=>{open.click();});
  const dialog=container.querySelector('dialog');assert.ok(dialog);assert.equal(dialog.open,true);
  assert.equal(dialog.querySelector('img')?.getAttribute('src'),media.url);
  await act(async()=>{root.render(<MemoryRouter><HwcContext.Provider value={harness.state}><MediaGallery media={[]}/></HwcContext.Provider></MemoryRouter>);});
  assert.equal(dialog.open,false,'Revocation closes the simulated viewer');
  assert.equal(dialog.querySelector('img'),null,'No stale enlarged image remains mounted');
  assert.equal(container.querySelector(`img[src="${media.url}"]`),null,'Neither thumbnail nor viewer retains the revoked media URL');
});

test('the unread message strip links only unread chats and preserves exact accessible counts',async()=>{
  const data=fixture();
  const privatePhoto:Media={id:'mia-photo',mime:'image/png',url:'/media/mia-photo'};
  const groupPhoto:Media={id:'group-photo',mime:'image/png',url:'/media/group-photo'};
  data.contacts[1]={...data.contacts[1],photo:privatePhoto};
  data.chats=[
    chatFixture(data,{id:'private/id with spaces',unreadCount:3}),
    chatFixture(data,{id:'group-chat',kind:'group',group_id:'group',title:'Family table',photo:groupPhoto,unreadCount:102}),
    chatFixture(data,{id:'thread-chat',kind:'thread',source_type:'message',source_id:'source',title:'Sunday lunch',unreadCount:1}),
    chatFixture(data,{id:'already-read',title:'Read chat',unreadCount:0}),
    chatFixture(data,{id:'invalid-count',title:'Negative chat',unreadCount:-2}),
  ];
  await render(<UnreadChats/>,{data});
  const strip=container.querySelector('section[aria-label="Unread messages"]');assert.ok(strip);
  const links=[...strip.querySelectorAll('a[aria-label]')];
  assert.equal(links.length,3,'Already read and invalid unread totals do not create shortcuts');
  const privateLink=links.find(link=>link.getAttribute('href')==='/chats/private%2Fid%20with%20spaces');assert.ok(privateLink);
  assert.equal(privateLink.getAttribute('aria-label'),'Mia, 3 unread messages, open chat');
  assert.equal(privateLink.querySelector('img')?.getAttribute('src'),privatePhoto.url,'A private chat uses the other person’s photo');
  const groupLink=links.find(link=>link.getAttribute('href')==='/chats/group-chat');assert.ok(groupLink);
  assert.equal(groupLink.getAttribute('aria-label'),'Family table, 102 unread messages, open group chat');
  assert.match(groupLink.textContent||'',/99\+/,'Large counts remain compact visually');
  assert.equal(groupLink.querySelector('img')?.getAttribute('src'),groupPhoto.url,'A group uses its own photo rather than a member’s photo');
  const threadLink=links.find(link=>link.getAttribute('href')==='/chats/thread-chat');assert.ok(threadLink);
  assert.equal(threadLink.getAttribute('aria-label'),'Sunday lunch, 1 unread message, open conversation');
  assert.equal(strip.querySelector('a[href="/chats/already-read"],a[href="/chats/invalid-count"]'),null);
});

test('the unread strip follows refreshed read state and removes revoked chats immediately',async()=>{
  const data=fixture();
  const privateChat=chatFixture(data,{id:'retained-chat',unreadCount:3});
  const revokedPhoto:Media={id:'revoked-chat-photo',mime:'image/png',url:'/media/revoked-chat-photo'};
  data.chats=[privateChat,chatFixture(data,{id:'revoked-chat',kind:'group',title:'Revoked group',photo:revokedPhoto,unreadCount:6})];
  const harness=await render(<UnreadChats/>,{data});
  assert.ok(container.querySelector(`img[src="${revokedPhoto.url}"]`));
  const updated:Bootstrap={...data,chats:[{...privateChat,unreadCount:5}]};
  await act(async()=>{root.render(<MemoryRouter><HwcContext.Provider value={{...harness.state,data:updated,revision:1}}><UnreadChats/></HwcContext.Provider></MemoryRouter>);});
  assert.equal(container.querySelector('a[href="/chats/retained-chat"]')?.getAttribute('aria-label'),'Mia, 5 unread messages, open chat');
  assert.equal(container.querySelector('a[href="/chats/revoked-chat"]'),null);
  assert.equal(container.querySelector(`img[src="${revokedPhoto.url}"]`),null,'Revoked chat media is no longer mounted');
  await act(async()=>{root.render(<MemoryRouter><HwcContext.Provider value={{...harness.state,data:{...updated,chats:[{...privateChat,unreadCount:0}]},revision:2}}><UnreadChats/></HwcContext.Provider></MemoryRouter>);});
  assert.equal(container.querySelector('a[href="/chats/retained-chat"]'),null,'A chat marked read no longer appears in the strip');
  assert.match(container.textContent||'',/caught up on messages/);
  assert.ok(container.querySelector('a[href="/chats"]'),'The empty strip still provides access to all chats');
});

test('the feed sidebar lists real sharing circles and keeps the current post and search when filtering',async()=>{
  const data=fixture();
  const custom='Neighbours & cousins';
  data.contacts=[...data.contacts,{...data.contacts[0],id:'second-family',name:'Another relative'},{...data.contacts[1],id:'custom-person',name:'A neighbour',category:custom}];
  data.groups=[{id:'chat-group',name:'Chess club group',emoji:'C',adult:0,description:'',ownerId:data.user.id,photo:null,role:'owner',members:[data.user],memberRoles:[{userId:data.user.id,role:'owner'}],notificationMuted:false}];
  await render(<><FeedSidebar/><CurrentRoute/></>,{data},['/?q=picnic&post=chosen-post&view=mine']);
  const circles=container.querySelector('[role="group"][aria-label="Filter posts by your circles"]');assert.ok(circles);
  const buttons=[...circles.querySelectorAll('button')];
  const circleButton=(name:string)=>{const button=buttons.find(item=>item.querySelector('strong')?.textContent===name);assert.ok(button,`Circle ${name} exists`);return button;};
  assert.equal(buttons.length,4);
  assert.equal(circleButton('All connections').querySelector('small')?.textContent,'4 people');
  assert.equal(circleButton('Family').querySelector('small')?.textContent,'2 people');
  assert.equal(circleButton('Friends').querySelector('small')?.textContent,'1 person');
  assert.equal(circleButton(custom).querySelector('small')?.textContent,'1 person');
  assert.equal(circleButton('All connections').getAttribute('aria-pressed'),'false','My posts is distinct from all connections');
  assert.doesNotMatch(circles.textContent||'',/Chess club group|Other/,'Chat groups and invented suggestions are not sharing circles');
  await act(async()=>{circleButton(custom).click();});
  const route=()=>{const output=container.querySelector('output[aria-label="Current route"]');assert.ok(output);return new URL(output.textContent||'',location.origin);};
  assert.equal(route().searchParams.get('circle'),custom,'The exact custom label survives URL encoding');
  assert.equal(route().searchParams.get('q'),'picnic');
  assert.equal(route().searchParams.get('post'),'chosen-post');
  assert.equal(route().searchParams.has('view'),false,'Selecting a circle leaves the own-posts view');
  assert.equal(circleButton(custom).getAttribute('aria-pressed'),'true');
  await act(async()=>{circleButton('All connections').click();});
  assert.equal(route().searchParams.has('circle'),false);
  assert.equal(route().searchParams.get('q'),'picnic');
  assert.equal(route().searchParams.get('post'),'chosen-post');
  assert.equal(circleButton('All connections').getAttribute('aria-pressed'),'true');
});

test('custom circles called all or mine remain distinct from the default feed views',async()=>{
  const data=fixture();
  data.contacts=[{...data.contacts[0],category:'all'},{...data.contacts[1],category:'mine'}];
  await render(<><FeedSidebar/><CurrentRoute/></>,{data},['/?circle=all']);
  const circles=container.querySelector('[role="group"][aria-label="Filter posts by your circles"]');assert.ok(circles);
  const byName=(name:string)=>{const button=[...circles.querySelectorAll('button')].find(item=>item.querySelector('strong')?.textContent===name);assert.ok(button);return button;};
  assert.equal(byName('All connections').getAttribute('aria-pressed'),'false');
  assert.equal(byName('all').getAttribute('aria-pressed'),'true');
  await act(async()=>{byName('mine').click();});
  const output=container.querySelector('output[aria-label="Current route"]');assert.ok(output);
  const route=new URL(output.textContent||'',location.origin);
  assert.equal(route.searchParams.get('circle'),'mine');
  assert.equal(route.searchParams.has('view'),false);
  assert.equal(byName('mine').getAttribute('aria-pressed'),'true');
  assert.equal(byName('All connections').getAttribute('aria-pressed'),'false');
});

test('the sidebar invitation action opens the existing scoped invitation and QR flow',async()=>{
  const data=fixture();
  const opened:{title:string;content:React.ReactNode}[]=[];
  await render(<FeedSidebar/>,{data,open:(title,content)=>opened.push({title,content})});
  const invite=container.querySelector<HTMLButtonElement>('button[aria-label="Create an invitation link or QR code"]');assert.ok(invite);
  await act(async()=>{invite.click();});
  assert.equal(opened.length,1);
  assert.ok(React.isValidElement(opened[0].content));
  assert.equal(opened[0].content.type,InviteForm,'The sidebar opens the working invitation form');
  const calls:{path:string;body:unknown}[]=[];
  const inviteUrl='http://localhost:4173/?invite=opaque-test-token';
  globalThis.fetch=async(input,options)=>{
    calls.push({path:pathOf(input),body:JSON.parse(String(options?.body||'{}'))});
    return json({id:'invitation',url:inviteUrl,category:'Friends',expires:'2026-10-20T10:00:00.000Z',svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29"><rect width="29" height="29" fill="white"/></svg>'});
  };
  await render(opened[0].content,{data});
  assert.equal(calls.length,0,'Opening the form does not silently create invitation tokens');
  await submit();
  assert.deepEqual(calls,[{path:'/api/invites',body:{category:'Friends',expiresHours:24}}]);
  assert.equal(container.querySelector<HTMLInputElement>('input[readonly]')?.value,inviteUrl);
  assert.ok(container.querySelector('svg[viewBox="0 0 29 29"]'),'The QR supplied by the local server appears beside the link');
  assert.match(container.textContent||'',/Friends · one use/);
});
