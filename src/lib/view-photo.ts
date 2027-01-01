export function viewPhoto(url?: string | null) {
  if (!url) return
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.93);display:flex;align-items:center;justify-content:center;padding:16px;cursor:pointer'
  const img = document.createElement('img')
  img.src = url
  img.style.cssText = 'max-width:100%;max-height:90%;object-fit:contain'
  box.appendChild(img)
  box.onclick = () => box.remove()
  document.body.appendChild(box)
}