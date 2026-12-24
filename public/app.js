const $ = selector => document.querySelector(selector)
const create = (tag, text, cls) => {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (cls) node.className = cls
  return node
}
const samples = [
  ['The last day of August','Memory','My sister took this on the day we packed up the house. I kept telling her to hurry. She kept saying the light was about to get good.\n\nShe was right.'],
  ['In the middle of a laugh','Confession','I still have the voice note you sent the night we missed the last train. Neither of us says a single word in it. When I forget what it felt like to be twenty, I press play.'],
  ['One more wave','Photograph','Every evening Dad would say “one more wave” until the lifeguard went home. This was the summer I finally learned to stand up on the board. He missed it because he was taking this picture.'],
  ['The shop on the corner','Memory','For the first six months in a new city I ate here every Friday. The first time the owner asked “the usual?” I walked home smiling.'],
  ['A garden of my own','Unfinished dream','I have carried the same packet of poppy seeds through five rented apartments. Someday I’ll have a patch of earth outside my kitchen window. I hope they still grow.'],
  ['The long way home','Photograph','We knew the shortcut. We always took the long road anyway. For another twelve minutes we could ride side by side and talk about who we were going to be.']
].map(([title,kind,story],i)=>({id:'sample'+i,title,kind,story,author:'Anonymous',sample:true,preview:i+'-24.webp',url:i+'-504.webp'}))

const all = [...samples]
const room = $('#room'), modal = $('#modal'), content = $('#content'), gallery = $('#gallery')
let items = all, current = 0, inside = false, timeout
function notify(message) {
  $('#notice').textContent = message
  clearTimeout(timeout)
  timeout = setTimeout(()=>$('#notice').textContent='',4500)
}
async function api(path,data) {
  const res = await fetch('/api/'+path,data ? {method:'POST',body:data} : {})
  const value = await res.json()
  if(!res.ok) throw new Error(value.error)
  return value
}
async function load() {
  try {
    for(let offset = 0;;offset+=24) {
      const rows = await api('stories?offset='+offset)
      for(const row of rows) if(!all.some(x=>x.id===row.id)) all.splice(all.length-samples.length,0,row)
      if(rows.length<24) break
    }
    if(inside) filter(items[current])
  } catch { notify('Showing sample stories. Reload to retry the archive.') }
}
load()

samples.forEach((item,i)=>{
  const button = create('button',null,'print')
  button.style.setProperty('--delay',-i*1.7+'s')
  button.style.setProperty('--d',i%3+1)
  const img = new Image()
  img.alt = item.title
  img.src = i+'-260.webp'
  button.append(img)
  button.onclick = ()=>openStory(item)
  $('#prints').append(button)
})
if(!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.addEventListener('pointermove',e=>{
    if(inside || modal.open || e.pointerType!=='mouse') return
    $('#prints').style.setProperty('--dx',(e.clientX/innerWidth-.5)*9+'px')
    $('#prints').style.setProperty('--dy',(e.clientY/innerHeight-.5)*10+'px')
  })
}

function enter(item) {
  inside = true
  document.body.classList.add('inside')
  $('#landing').inert = true
  gallery.hidden = false
  room.value = ''
  filter(item)
  $('#read').focus({preventScroll:true})
}
function exit() {
  inside = false
  document.body.classList.remove('inside')
  $('#landing').inert = false
  gallery.hidden = true
  $('#hall').replaceChildren()
  $('#enter').focus({preventScroll:true})
}
$('#enter').onclick = ()=>enter(all[0])
$('#home').onclick = $('#exit').onclick = exit
$('#random').onclick = ()=>openStory(all[Math.floor(Math.random()*all.length)])
function filter(selected) {
  gallery.dataset.room = room.value
  items = all.filter(item=>!room.value || item.kind===room.value)
  current = Math.max(0,items.indexOf(selected))
  render()
}
room.onchange = ()=>filter()
const original = item => item.url || '/api/photo/'+item.id
function render() {
  const hall = $('#hall')
  const visible = new Set()
  for(let d=-2;d<=2;d++) {
    if(d < -Math.floor((items.length-1)/2) || d>Math.floor(items.length/2)) continue
    const item = items[(current+d+items.length)%items.length]
    visible.add(item.id)
    let frame = document.getElementById(item.id)
    if(!frame) {
      frame = create('button',null,'frame')
      frame.id = item.id
      const art = item.preview ? new Image() : create('div','✦','art')
      if(item.preview) art.alt = ''
      frame.append(art,create('strong',item.title),create('small',item.author+(item.sample?' · Sample':'')))
      hall.append(frame)
    }
    const art = frame.firstChild
    if(item.preview) {
      const src = d ? item.preview : original(item)
      if(art.getAttribute('src')!==src) art.src = src
    }
    frame.onclick = ()=>d ? walk(d) : openStory(item)
    frame.tabIndex = d ? -1 : 0
    const x = innerWidth*(innerWidth<720?.56:.46)*d
    frame.style.transform = 'translate3d('+x+'px,0,'+(-Math.abs(d)*465)+'px) rotateY('+(-Math.sign(d)*32)+'deg)'
    frame.style.filter = d?'blur('+Math.abs(d)*3+'px)':'none'
    frame.style.opacity = d ? .74/Math.abs(d) : 1
    frame.style.zIndex = 3-Math.abs(d)
    frame.classList.toggle('near',d===0)
  }
  for(const child of [...hall.children]) if(!visible.has(child.id)) child.remove()
  $('#count').textContent = String(current+1).padStart(2,'0')+' / '+String(items.length).padStart(2,'0')
  for(const id of ['#next','#back','#guide']) $(id).hidden = items.length===1
}
window.addEventListener('resize',()=>{ if(inside) render() })
function walk(delta) {
  current = (current+delta+items.length)%items.length
  render()
}
$('#read').onclick = ()=>openStory(items[current])
$('#next').onclick = ()=>walk(1)
$('#back').onclick = ()=>walk(-1)
document.addEventListener('keydown',e=>{
  if(modal.open || !inside || e.target===room) return
  if(e.key==='Escape') exit()
  if(['ArrowRight','ArrowUp','w','d'].includes(e.key)) walk(1)
  if(['ArrowLeft','ArrowDown','a','s'].includes(e.key)) walk(-1)
})
let last = 0, start
gallery.onwheel = e=>{
  const delta = Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
  if(!modal.open && Math.abs(delta)>9 && Date.now()-last>680) {
    walk(Math.sign(delta))
    last = Date.now()
  }
}
gallery.ontouchstart = e=>start=e.touches[0].clientX
gallery.ontouchend = e=>{
  const delta = start-e.changedTouches[0].clientX
  if(Math.abs(delta)>45) walk(Math.sign(delta))
}

function show(template) {
  content.replaceChildren(template ? $(template).content.cloneNode(true) : '')
  modal.className = ''
  modal.showModal()
  modal.scrollTop = 0
}
$('#close').onclick = ()=>modal.close()
modal.onclick = e=>{
  if(e.target===modal) modal.close()
}
$('#about').onclick = ()=>show('#intro')
function submit(form,callback) {
  form.onsubmit = async e=>{
    e.preventDefault()
    const button = form.querySelector('button')
    const status = form.querySelector('output')
    button.disabled = true
    status.textContent = 'Saving…'
    try {
      await callback(new FormData(form))
      status.textContent = ''
    } catch(error) {status.textContent = error.message}
    finally {button.disabled = false}
  }
}
$('#share').onclick = ()=>{
  show('#submission')
  const form = content.querySelector('form')
  form.elements.kind.onchange = ()=>form.elements.photo.required = form.elements.kind.value==='Photograph'
  submit(form,async data=>{
    const file = data.get('photo')
    if(file.size>8388608) throw Error('Choose a photo under 8 MB.')
    if(file.size) {
      const bitmap = await createImageBitmap(file)
      const canvas = create('canvas')
      const scale = 24/Math.max(bitmap.width,bitmap.height)
      canvas.width = Math.max(1,Math.round(bitmap.width*scale))
      canvas.height = Math.max(1,Math.round(bitmap.height*scale))
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
      bitmap.close()
      data.set('preview',canvas.toDataURL('image/jpeg',.55))
    }
    const item = await api('stories',data)
    all.unshift(item)
    modal.close()
    enter(item)
    notify('Your story is on display.')
  })
}

function openStory(item) {
  show()
  modal.className = item.preview?'view':''
  if(item.preview) {
    const image = new Image()
    image.src = original(item)
    image.className = 'full'
    image.alt = item.title
    image.onclick = ()=>image.classList.toggle('zoom')
    content.append(image)
  }
  const panel = create('section',null,'panel')
  content.append(panel)
  const links = create('div',null,'links')
  links.append(create('strong',item.author))
  for(const [site,handle] of Object.entries(JSON.parse(item.socials || '{}'))) {
    if(site==='Discord') links.append(create('span','Discord @'+handle))
    else {
      const link = create('a',site+' @'+handle+' ↗')
      link.href = (site==='X'?'https://x.com/':'https://instagram.com/')+encodeURIComponent(handle)
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      links.append(link)
    }
  }
  panel.append(create('small',item.kind+(item.sample?' · Sample fiction':'')),create('h2',item.title),links,create('p',item.story),create('h3','Comments'))
  const form = create('form')
  form.id = 'discussion'
  form.innerHTML = '<input name="author" maxlength="32" aria-label="Comment display name" placeholder="Name (optional)"><textarea aria-label="Comment" name="body" maxlength="500" required rows="2" placeholder="Leave a kind thought…"></textarea><output></output><button class="primary">Post comment</button>'
  const list = create('div'), more = create('button','Loading…')
  panel.append(form,list,more)
  const path = 'comments/'+item.id
  function comment(row) {
    const article = create('article')
    article.append(create('strong',row.author),create('small',' · '+new Date(row.created).toLocaleDateString()),create('p',row.body))
    return article
  }
  let before = ''
  async function refresh() {
    more.disabled = true
    try {
      const rows = await api(path+before)
      if(!before) list.replaceChildren()
      rows.forEach(row=>list.append(comment(row)))
      more.hidden = rows.length<30
      if(rows.length) before='?before='+rows.at(-1).id
      more.textContent = 'Earlier comments'
      if(!list.children.length) list.textContent = 'Be the first to comment.'
    } catch {more.textContent = 'Retry loading comments'}
    finally {more.disabled = false}
  }
  more.onclick = refresh
  refresh()
  submit(form,async data=>{
    await api(path,data)
    form.elements.body.value=''
    before=''
    await refresh()
    list.scrollIntoView({block:'nearest'})
  })
}
