const lucide=require('lucide')
const names='BookOpen Heart ShoppingBasket ShoppingCart Refrigerator ChevronDown Search SlidersHorizontal LayoutGrid Coffee Soup CookingPot Salad CakeSlice ArrowUpDown Clock Flame Users Plus Minus Check X Trash2 ChevronRight MapPin RefreshCw Pencil ArrowLeft ExternalLink ListFilter Copy Package CheckCheck LoaderCircle Archive Carrot CircleCheck ChefHat HandCoins ListOrdered Utensils Crosshair'.split(' ')
const icons=Object.fromEntries(names.map(name=>[name,lucide[name].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([key,value])=>key+'="'+value+'"').join(' ')+'/>').join('')]))
require('fs').writeFileSync('public/icons.mjs','// Lucide icons. See lucide-license.txt\nexport default '+JSON.stringify(icons))
