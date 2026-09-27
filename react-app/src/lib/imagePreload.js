const inFlight = new Map()
const queue = []
const MAX_CONCURRENT_IMAGES = 2
let active = 0

function drainQueue() {
  while (active < MAX_CONCURRENT_IMAGES && queue.length) {
    const { url, resolve, reject } = queue.shift()
    active += 1
    const image = new Image()
    image.onload = () => {
      active -= 1
      inFlight.delete(url)
      resolve(url)
      drainQueue()
    }
    image.onerror = () => {
      active -= 1
      inFlight.delete(url)
      reject(new Error(`Unable to load image: ${url}`))
      drainQueue()
    }
    image.src = url
  }
}

export function preloadImage(url) {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null)
  if (!inFlight.has(url)) {
    inFlight.set(url, new Promise((resolve, reject) => {
      queue.push({ url, resolve, reject })
      drainQueue()
    }))
  }
  return inFlight.get(url)
}

export function preloadImages(urls) {
  return Promise.allSettled([...new Set(urls.filter(Boolean))].map(preloadImage))
}

export function uniqueImageUrls(cards, startIndex = 0, caseCount = 2) {
  const urls = []
  const end = Math.min(cards.length, startIndex + caseCount)

  for (let i = startIndex; i < end; i += 1) {
    const firstImage = cards[i]?.images?.[0] || cards[i]?.image
    if (firstImage && !urls.includes(firstImage)) urls.push(firstImage)
  }

  return urls
}

export function preloadCaseImages(cards, startIndex = 0, caseCount = 2) {
  return preloadImages(uniqueImageUrls(cards, startIndex, caseCount))
}
