import { t } from './i18n.ts'

export async function imageData(file: File): Promise<string> {
  if (!file.type.startsWith('image/') || file.size > 30 * 1024 * 1024) throw Error(t('اختر صورة أصغر من 30 ميجابايت', 'Choose an image under 30 MB'))
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 2240 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/webp', 0.92)
}

export function download(href:string, filename:string) {
  const anchor = document.createElement('a')
  anchor.href=href
  anchor.download=filename.replace(/[\\/:*?"<>|]/g,'-')
  anchor.click()
}
