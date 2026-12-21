// One place for the app's icons (Tabler, MIT). Screens ask for a meaning, not a drawing.
import { IconCamera, IconLanguage, IconVolume,
  IconSun, IconWallet, IconToolsKitchen2, IconBarbell, IconLayoutGrid, IconPlus, IconMoon, IconDroplet, IconScale,
  IconCheck, IconX, IconChevronLeft, IconChevronRight, IconHome, IconCar, IconShoppingCart, IconHeartbeat, IconRepeat,
  IconDeviceGamepad2, IconShirt, IconBuildingBank, IconShield, IconClock, IconTrophy, IconPlayerPlay, IconPlayerPause,
  IconPlayerSkipForward, IconMinus, IconPencil, IconFlame, IconTarget, IconCalendar, IconListCheck, IconBook, IconSettings,
  IconChartBar, IconUser, IconBarcode, IconSearch, IconStar, IconTrash, IconInfoCircle, IconAlertTriangle, IconArrowUp,
  IconBriefcase, IconBed, IconCoffee, IconBoxModel2, IconArmchair2, IconBell, IconLine, IconSettingsCog, IconEqual,
  IconInfinity, IconLink, IconBike, IconArrowsExchange, IconStretching, IconRun, IconCash, IconCoin, IconPigMoney,
  IconReceipt, IconBolt, IconWalk, IconMenu2, IconArrowBackUp, IconHourglass, IconBackspace, IconCalendarWeek,
  IconRefresh, IconHomeOff, IconDumbbell, IconArrowBarToUp, IconCircleCheck, IconCalendarEvent, IconStack2,
  IconTimeline, IconSchool, IconDots, IconSunrise, IconZzz, IconMoodSmile, IconRotate, IconArrowDown, IconSparkles,
  IconBuildingStore, IconEgg, IconMilk, IconMeat, IconFish, IconSalad, IconBread, IconApple, IconCookie, IconBottle,
  IconMicrophone, IconDownload, IconUpload, IconDeviceMobile, IconBrandGoogle, IconBrandWindows, IconCalendarPlus, IconPlugConnected,
  IconId, IconUsers, IconNotebook, IconChecklist, IconFolders, IconCalendarDue, IconCake, IconCreditCard, IconTrendingDown, IconSend
} from "@tabler/icons-react";

const MAP = {
  // navigation and areas
  today: IconSun, money: IconWallet, food: IconToolsKitchen2, training: IconBarbell, more: IconLayoutGrid, menu: IconMenu2,
  sleep: IconMoon, water: IconDroplet, weight: IconScale, tasks: IconListCheck, week: IconCalendarWeek, goals: IconTarget,
  year: IconChartBar, library: IconBook, routine: IconClock, settings: IconSettings, grid: IconStack2, user: IconUser,
  // actions
  plus: IconPlus, minus: IconMinus, check: IconCheck, close: IconX, back: IconChevronLeft, next: IconChevronRight,
  edit: IconPencil, trash: IconTrash, search: IconSearch, barcode: IconBarcode, star: IconStar, swap: IconArrowsExchange,
  play: IconPlayerPlay, pause: IconPlayerPause, skip: IconPlayerSkipForward, undo: IconArrowBackUp, refresh: IconRefresh,
  backspace: IconBackspace, dots: IconDots, rotate: IconRotate, up: IconArrowUp, down: IconArrowDown,
  // states
  info: IconInfoCircle, alert: IconAlertTriangle, trophy: IconTrophy, flame: IconFlame, timer: IconHourglass,
  mic: IconMicrophone, download: IconDownload, upload: IconUpload, phone: IconDeviceMobile, google: IconBrandGoogle, microsoft: IconBrandWindows,
  addEvent: IconCalendarPlus, connect: IconPlugConnected, study: IconSchool, link: IconLink, language: IconLanguage, volume: IconVolume,
  done: IconCircleCheck, bolt: IconBolt, calendar: IconCalendar, event: IconCalendarEvent, timeline: IconTimeline, sparkles: IconSparkles, camera: IconCamera,
  // finance areas
  home: IconHome, car: IconCar, cart: IconShoppingCart, heart: IconHeartbeat, subscriptions: IconRepeat, leisure: IconDeviceGamepad2,
  personal: IconShirt, bank: IconBuildingBank, shield: IconShield, cash: IconCash, coin: IconCoin, savings: IconPigMoney, receipt: IconReceipt,
  store: IconBuildingStore, card: IconCreditCard, cut: IconTrendingDown,
  // life map
  deadline: IconCalendarDue, doc: IconId, people: IconUsers, journal: IconNotebook, habits: IconChecklist, projects: IconFolders, cake: IconCake, send: IconSend, games: IconDeviceGamepad2,
  // routine kinds
  work: IconBriefcase, intern: IconSchool, gym: IconDumbbell, rest: IconBed, free: IconMoodSmile, coffee: IconCoffee, sunrise: IconSunrise, zzz: IconZzz,
  walk: IconWalk, run: IconRun, stretch: IconStretching, "home-off": IconHomeOff,
  // equipment
  barbell: IconBarbell, dumbbells: IconDumbbell, rack: IconBoxModel2, bench: IconArmchair2, kettlebell: IconBell, cable: IconLine,
  machines: IconSettingsCog, pullupbar: IconArrowBarToUp, dipbars: IconEqual, bands: IconInfinity, trx: IconLink, cardio: IconBike,
  // food groups
  egg: IconEgg, milk: IconMilk, meat: IconMeat, fish: IconFish, salad: IconSalad, bread: IconBread, fruit: IconApple, snack: IconCookie, drink: IconBottle
};

/** <Ico name="money" /> — decorative by default; pass `label` when the icon carries meaning alone. */
export function Ico({ name, size = 22, stroke = 1.8, label, className = "" }) {
  const C = MAP[name] || IconDots;
  return <C size={size} stroke={stroke} className={"ico " + className} aria-hidden={label ? undefined : true} aria-label={label} role={label ? "img" : undefined} />;
}

export const hasIcon = name => !!MAP[name];
