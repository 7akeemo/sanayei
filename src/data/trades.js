export const TRADES = [
  { id: 'carpentry', nameAr: 'نجارة', nameEn: 'Carpentry', descAr: 'أبواب، شبابيك، أثاث وإصلاحات خشب', descEn: 'Doors, windows, furniture and wood repairs' },
  { id: 'plumbing', nameAr: 'سباكة', nameEn: 'Plumbing', descAr: 'مواسير، حنفيات، تسريبات وصرف صحي', descEn: 'Pipes, faucets, leaks and drainage' },
  { id: 'electricity', nameAr: 'كهرباء', nameEn: 'Electrical', descAr: 'توصيلات، مفاتيح، إضاءة وأعطال', descEn: 'Wiring, switches, lighting and faults' },
  { id: 'painting', nameAr: 'دهانات', nameEn: 'Painting', descAr: 'دهان شقق، معجون وديكورات', descEn: 'Apartment painting, putty and decor' },
  { id: 'ac', nameAr: 'تكييف', nameEn: 'Air Conditioning', descAr: 'تركيب وصيانة وشحن تكييفات', descEn: 'AC installation, maintenance and gas refill' },
  { id: 'blacksmith', nameAr: 'حدادة', nameEn: 'Blacksmithing', descAr: 'أبواب حديد، سلالم وبرجولات', descEn: 'Iron doors, stairs and pergolas' },
  { id: 'aluminum', nameAr: 'ألوميتال', nameEn: 'Aluminum', descAr: 'شبابيك وأبواب ألوميتال ومطابخ', descEn: 'Aluminum windows, doors and kitchens' },
  { id: 'appliances', nameAr: 'صيانة أجهزة', nameEn: 'Appliance Repair', descAr: 'غسالات، تلاجات، بوتاجازات وسخانات', descEn: 'Washers, fridges, stoves and heaters' },
]

function findTrade(tradeId) {
  for (const item of TRADES) {
    if (item.id === tradeId) return item
  }
  return null
}

export function tradeName(tradeId, lang = 'ar') {
  const trade = findTrade(tradeId)
  if (!trade) return tradeId
  if (lang === 'ar') return trade.nameAr
  return trade.nameEn
}

export function tradeDesc(tradeId, lang = 'ar') {
  const trade = findTrade(tradeId)
  if (!trade) return ''
  if (lang === 'ar') return trade.descAr
  return trade.descEn
}
