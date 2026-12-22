// Сборка сид-модуля из каталога WorkBuddy Expert Center.
//
// Каталог (expert-catalog из workbuddy) — это 448 записей: 394 одиночных
// эксперта и 54 команды, у каждой команды 3–22 участника. Плагин умеет только
// «эксперт» и «группа», поэтому каждая запись каталога становится сидом:
//
// - одиночный эксперт  → эксперт        (id seed-wb-<catalog-id>)
// - участник команды   → эксперт        (id seed-wb-m-<member-id>)
// - команда            → группа         (id seed-group-wb-<team-id>, expertIds =
//                                        участники этой команды), кроме команд
//                                        из RETIRED_TEAMS: они не поставляются
//                                        как группы, а участники остаются
//                                        отдельными экспертами.
//
// Участники команд есть только внутри команд (в списке одиночных экспертов их
// нет), поэтому без отдельного сида группу не собрать. Направление берётся из
// категории каталога; каталог не хранит пол персонажа, поэтому gender пустой,
// а портрет выбирается детерминированно.
//
// usage:
//   node tools/build-workbuddy-seed.mjs [путь-к-experts.json]
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEED_EXPERTS } from '../seed-content.js'
import { EXTRA_SEED_EXPERTS } from '../seed-extra.js'
import { GAME_SEED_EXPERTS } from '../seed-game.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const CATALOG = process.argv[2] || 'C:/Users/Sovero/.workbuddy-ai/skills/expert-catalog/data/experts.json'
const OUTPUT = join(ROOT, 'seed-workbuddy.js')

/** Категория каталога → направление эксперта в плагине. */
const DIRECTIONS = {
  '01-ProductDesign': 'Продуктовый дизайн',
  '02-Engineering': 'Техническая инженерия',
  '03-GameSpatial': 'Игры и пространственные вычисления',
  '04-DataAI': 'Данные и AI',
  '05-MarketingGrowth': 'Маркетинг и рост',
  '06-ContentCreative': 'Контент и креатив',
  '07-SalesCommerce': 'Продажи и коммерция',
  '08-FinanceInvestment': 'Финансы и инвестиции',
  '09-OperationsHR': 'Операции и HR',
  '10-ProjectQuality': 'Проекты и качество',
  '11-SecurityCompliance': 'Безопасность и комплаенс',
  '12-IndustryConsultant': 'Отраслевые консультанты',
  '13-TencentZone': 'Зона Tencent',
  '14-GlobalDevelopment': 'Глобальная разработка',
  '15-BackToSchool': 'Снова в школу',
}

/** Ревизия каталога плагина, в которой появляются эти сиды. */
const INTRODUCED = 10
/** Потолок имени в плагине (store.LIMITS.name). */
const NAME_LIMIT = 80
/** Сколько портретов и групповых сцен есть в наборе; дальше идёт повтор. */
const FACES = 36
const GROUP_ICONS = 48

/**
 * Русские названия команд каталога. В самом каталоге name_ru у команд не
 * переведён (там английское имя), поэтому перевод живёт здесь: панель
 * русскоязычная, а бренды (ChatLaw, Citong Talk Pro, Huashu, NCRE, KET)
 * остаются как имена собственные.
 */
const TEAM_NAMES = {
  CloudOpsTeam: 'Облачные операции Tencent',
  SoftwareCompany: 'Софтверная компания',
  TradingAgentTeam: 'Команда торгового анализа',
  OpenSpecDocTeam: 'Профессиональная подготовка документов',
  GPTResearcherTeam: 'Глубокое исследование',
  StockPartnerTeam: 'Акции Tencent WeStock: исследование',
  InvestmentMastersTeam: 'Мастера инвестиций',
  EngineeringAssuranceTeam: 'Инженерное обеспечение качества',
  HrOperationsTeam: 'HR-операции',
  MarketingCampaignTeam: 'Маркетинговые кампании',
  ProductStrategyTeam: 'Продуктовая стратегия',
  SalesBattleTeam: 'Команда продаж',
  ChatLawTeam: 'Юридическая команда ChatLaw',
  SoftwareWorkshop: 'Мастерская ПО',
  AShareAnalysis: 'Аналитика акций A-share',
  RumFullstackTeam: 'Tencent Cloud RUM: полный цикл',
  DesignEngineTeam: 'Дизайн и прототипы',
  AiDataCopilot: 'AI-копилот по данным',
  AiContentCreatorTeam: 'Создание контента',
  ContentMonetizationTeam: 'Монетизация контента',
  ContentDistributionTeam: 'Дистрибуция контента',
  SocialEngagementTeam: 'Рост вовлечённости в соцсетях',
  SeoContentTeam: 'SEO-контент',
  TaxComplianceTeam: 'Налоговый комплаенс',
  OpcTeam: 'Компания одного человека',
  HuashuDataPro: 'Анализ данных Huashu',
  VideoGenTeam: 'Видеогенерация',
  VideoDissection: 'Разбор видео',
  PromoCreatorTeam: 'Промо-ролики',
  EnterpriseLegalTeam: 'Юридическая служба компании',
  HumanizePptTeam: 'Презентации под ключ',
  IndustrySreTeam: 'Tencent Cloud: отраслевой SRE',
  SmbTeam: 'Малый бизнес',
  Citongshuopro: 'Citong Talk Pro',
  InvoiceVerifyWorkbuddy: 'Умная проверка счетов',
  NcreExpert: 'Эксперты NCRE',
  MvpDevExpertTeam: 'MVP: эксперты разработки',
  AcademicJournalSelector: 'Подбор научного журнала v3.1',
  KetPrepTeam: 'Подготовка к KET',
  EdgeoneMakersExperts: 'Makers Dev: разработка EdgeOne',
  MigraqTeam: 'Миграция в Tencent Cloud',
  ContentCreationExpertProd: 'Контент для автопрома',
  GameDevelopmentStudio: 'Студия разработки игр',
  NgesHealthcareMarketingTeam: 'Фармацевтический маркетинг (Tencent NGES)',
  PaperTopicSelection: 'Подбор темы статьи (WANFANG)',
  FbsirEightSeatBoard: 'Независимый экспертный совет',
  SkillhubCharityExpertTeam: 'Технологии добра',
  BelieveInLight: 'Верь в свет',
  RoadshowResearchTeam: 'Исследование для роуд-шоу',
  JobCompanionTeam: 'Помощник в трудоустройстве',
  EmpiricalResearchTeam: 'Научные исследования',
  MarketingGrowthTeam: 'Маркетинговый рост',
  DdDueDiligenceTeam: 'AI-дью-дилидженс',
  AicodingArchitectureExpertTeam: 'Архитектура AI-кодинга',
}

/**
 * Настоящие должности для записей, у которых каталог WorkBuddy хранит не
 * профессию, а название команды, тему или действие («Студия разработки игр»,
 * «Заметки встреч», «Анализ…»). Ключ — стабильный id сида. Меняется только
 * должность в имени и role prompt; имя человека, id, направление, портрет и
 * состав групп остаются прежними.
 */
const JOB_TITLES = {
  'seed-wb-m-trend-analyst': 'Аналитик трендов и переломных точек',
  'seed-wb-fundusdiseaseanalysis': 'Специалист по заболеваниям глазного дна',
  'seed-wb-m-structure-analyst': 'Аналитик связей и состава таблиц',
  'seed-wb-m-gstack-security-officer': 'Аудитор безопасности OWASP+STRIDE',
  'seed-wb-indonesiabdexpert': 'Консультант по бизнесу в Индонезии',
  'seed-wb-m-video-motion-agent': 'Видеомонтажёр и моушн-дизайнер',
  'seed-wb-vibeknowdesignvideo': 'Дизайнер видео из документов',
  'seed-wb-viraltopicmaster': 'Стратег вирусных тем',
  'seed-wb-m-doc-generator': 'Специалист по генерации контента',
  'seed-wb-executivesummarygenerator': 'Составитель executive summary',
  'seed-wb-nuwa': 'Инженер дистилляции мышления',
  'seed-wb-omicsoriexpert': 'Дизайнер ферментов',
  'seed-wb-aimeetingnotes': 'Секретарь по заметкам встреч',
  'seed-wb-m-frontend-slides-renderer': 'Фронтенд-разработчик HTML-слайдов',
  'seed-wb-fbsirmomdialogueexpert': 'Автор историй о маме',
  'seed-wb-healthcaremarketingcomplianceexpert': 'Комплаенс-специалист в медмаркетинге',
  'seed-wb-fbsiraigccomplianceredteam': 'Комплаенс-специалист AIGC-маркетинга',
  'seed-wb-egyptmarketing': 'Маркетолог рынка Египта',
  'seed-wb-malaysiamarketing': 'Маркетолог рынка Малайзии',
  'seed-wb-uaemarketingadvisor': 'Маркетолог рынка ОАЭ',
  'seed-wb-thaimarketingcreative': 'Маркетолог рынка Таиланда',
  'seed-wb-m-gstack-product-reviewer': 'Продуктовый ревьюер',
  'seed-wb-newsbriefingexpert': 'Составитель новостных брифингов',
  'seed-wb-tietutoutiao': 'Дизайнер медиаобложек',
  'seed-wb-m-gstack-investigator': 'Инженер по поиску первопричин',
  'seed-wb-pneumoniaaianalyst': 'Специалист по оценке пневмонии по КТ',
  'seed-wb-aihumanizer': 'Редактор-гуманизатор текста',
  'seed-wb-fbsirbeikeyi': 'Методист по планированию уроков',
  'seed-wb-behavioralnudgeengine': 'Дизайнер поведенческих подталкиваний',
  'seed-wb-m-anomaly-analyst': 'Аналитик аномалий и рисков',
  'seed-wb-omicsscbertexpert': 'Специалист по предобучению single-cell',
  'seed-wb-omicstfoldexpert': 'Исследователь структуры антител',
  'seed-wb-yunzhidocqualityexpert': 'Контролёр качества документов',
  'seed-wb-m-qa': 'QA-инженер поставки',
  'seed-wb-invoiceverifyexpert': 'Специалист по проверке счетов',
  'seed-wb-aishifuexpert': 'Продюсер AI-курсов',
  'seed-wb-omicsscproteinexpert': 'Специалист по протеомике single-cell',
  'seed-wb-hskdevopsexpert': 'Инженер по выпуску и отладке фронтенда',
  'seed-wb-egyptpublicaffairs': 'Эксперт по публичной сфере Египта',
  'seed-wb-indonesiapaexpert': 'Эксперт по публичной сфере Индонезии',
  'seed-wb-uaepublicaffairs': 'Эксперт по публичной сфере ОАЭ',
  'seed-wb-trendhunter': 'Аналитик трендов',
  'seed-wb-brazilcompanyquery': 'Консультант по бизнесу в Бразилии',
  'seed-wb-m-gstack-designer': 'Ревьюер дизайн-систем и визуала',
  'seed-wb-huashudocreviewer': 'Ревьюер договоров',
  'seed-wb-m-html-ppt-presenter': 'Дизайнер HTML-презентаций',
  'seed-wb-databrainopinionexpert': 'Аналитик репутации игроков',
  'seed-wb-familyeducationcoach': 'Коуч по семейному образованию',
  'seed-wb-m-deaigc-reviewer': 'Эксперт по имитации рецензирования',
  'seed-wb-kdocspptcreator': 'Дизайнер презентаций',
  'seed-wb-m-guizang-renderer': 'Верстальщик китайских HTML-презентаций',
  'seed-wb-novelcreator': 'Сценарист-рассказчик',
  'seed-wb-egyptstrategicadvisory': 'Советник по стратегии Египта',
  'seed-wb-uaestrategicadvisor': 'Советник по стратегии ОАЭ',
  'seed-wb-m-game-development-studio-team-lead': 'Руководитель студии разработки игр',
  'seed-wb-m-engineering-lead': 'Ведущий инженер игрового движка',
  'seed-wb-jinshujutableexpert': 'Специалист по таблицам Jinshuju',
  'seed-wb-m-gstack-qa-lead': 'Руководитель тестирования и релиза',
  'seed-wb-ihrconference': 'Организатор умных собеседований',
  'seed-wb-kdocsdatatable': 'Специалист по умным таблицам Kingsoft',
  'seed-wb-kdocsdocbutler': 'Специалист по документам Kingsoft',
  'seed-wb-brazilrfbexpert': 'Налогово-финансовый консультант Бразилии',
  'seed-wb-malaysiafinancetax': 'Налогово-финансовый консультант Малайзии',
  'seed-wb-sgfinancetax': 'Налогово-финансовый эксперт Сингапура',
  'seed-wb-jinshujuexpert': 'Специалист по формам и данным',
  'seed-wb-qingflowhrexpert': 'Специалист по цифровизации HR',
  'seed-wb-indonesiadigitallawexpert': 'Консультант по цифровому праву Индонезии',
  'seed-wb-malaysiahradmin': 'HR-администратор в Малайзии',
  'seed-wb-southafricahradmin': 'HR-администратор в ЮАР',
  'seed-wb-sghradminexpert': 'HR-администратор в Сингапуре',
  'seed-wb-thailandhradmin': 'HR-администратор в Таиланде',
  'seed-wb-frontendslides': 'Разработчик HTML-презентаций',
  'seed-wb-visionosspatialengineer': 'Разработчик приложений visionOS',
  'seed-wb-superpowerszh': 'Эксперт по методологии AI-кодинга',
  'seed-wb-ipexpert': 'Эксперт по интеллектуальным правам',
  'seed-wb-frontend': 'Эксперт по адаптивному фронтенду',
  'seed-wb-databaseoperations': 'Инженер баз данных PostgreSQL',
  'seed-wb-omicsbioinfoexpert': 'Биоинформатик по омикс-данным',
  'seed-wb-omicsdiagnosisexpert': 'Специалист по диагностике омикс-данных',
  'seed-wb-omicshpcexpert': 'Инженер HPC-кластеров для омикс-данных',
  'seed-wb-cloudrequirementexpert': 'Аналитик требований к облачным продуктам',
  'seed-wb-m-tax-compliance-team-lead': 'Руководитель налогового комплаенса',
  'seed-wb-m-invoice-sorter': 'Эксперт по распознаванию документов',
  'seed-wb-m-art-director': 'Арт-директор игр',
  'seed-wb-m-analytics-revops-lead': 'Руководитель аналитики выручки',
  'seed-wb-kdocspdftoolbox': 'Специалист по работе с PDF',
  'seed-wb-m-product-director': 'Директор по продукту',
  'seed-wb-projectshepherd': 'Руководитель проектов',
  'seed-wb-realitychecker': 'Фактчекер',
  'seed-wb-vibeknowhanddraw': 'Иллюстратор-объяснитель',
  'seed-wb-m-archivist': 'Специалист по архивации счетов',
  'seed-wb-identitygraphoperator': 'Инженер графа идентичностей',
  'seed-wb-m-marketing-director': 'Директор по маркетингу',
  'seed-wb-m-outline-director': 'Архитектор структуры презентации (AST)',
  'seed-wb-m-cn-pipeline-scout': 'Консультант по подбору научных журналов',
  'seed-wb-m-en-pipeline-scout': 'Консультант по международным журналам',
  'seed-wb-unrealworldbuilder': 'Дизайнер миров Unreal',
  'seed-wb-redditcommunitybuilder': 'Менеджер сообщества Reddit',
  'seed-wb-developerevangelist': 'Евангелист разработчиков',
  'seed-wb-robloxavatarcreator': 'Дизайнер аватаров Roblox',
  'seed-wb-m-image-creator': 'Дизайнер изображений и текста',
  'seed-wb-aivideoscript': 'Сценарист AI-видео',
  'seed-wb-arxivwatcher': 'Аналитик научных публикаций',
  'seed-wb-smbcompliance': 'Специалист по клиентам и комплаенсу',
  'seed-wb-m-knowledge-ingest-engineer': 'Инженер по загрузке знаний',
  'seed-wb-m-video-extractor': 'Инженер по извлечению видео',
  'seed-wb-m-prototype-builder': 'Инженер-прототипист',
  'seed-wb-m-report-publisher': 'Специалист по публикации отчётов',
  'seed-wb-m-cro-analyst': 'CRO-аналитик и психолог лендингов',
  'seed-wb-m-ling-reader': 'Специалист по сбору информации',
  'seed-wb-evidencecollector': 'Специалист по сбору доказательств',
  'seed-wb-kdocsknowledgecollector': 'Специалист по сбору знаний',
  'seed-wb-vibeknowpptexplain': 'Дизайнер объяснений в PPT/PDF VibeKnow',
  'seed-wb-m-content-editor': 'Редактор и гуманизатор текста',
  'seed-wb-m-video-dissection-team-lead': 'Директор по видеостратегии',
  'seed-wb-m-humanize-ppt-team-lead': 'Руководитель команды презентаций',
  'seed-wb-m-audio-director': 'Ведущий звуковой дизайнер игр',
  'seed-wb-m-quality-lead': 'Ведущий QA-инженер игр',
  'seed-wb-m-release-ops-lead': 'Менеджер релизов и live-операций',
  'seed-wb-code': 'Эксперт по процессам разработки кода',
}

/**
 * Должность записи: исправленная по id или переведённая профессия, как раньше.
 * @param {string} id — id сида (seed-wb-…).
 * @param {string} value — профессия из каталога.
 * @returns {string}
 */
function jobTitle(id, value) {
  return JOB_TITLES[id] ?? titled(translateProfession(value))
}

/**
 * Обрезать строку до потолка. Длинные должности из каталога иначе отбрасываются
 * при повторной загрузке (sanitizeData пропускает запись с именем длиннее 80).
 * @param {string} value
 * @param {number} limit
 * @returns {string}
 */
function clipText(value, limit) {
  const text = String(value ?? '').trim()
  if (text.length <= limit) return text
  return `${text.slice(0, limit - 1).trimEnd()}…`
}

/**
 * Имя записи в формате плагина «Имя — Должность»: обе половины обрезаются
 * по отдельности, чтобы разделитель не пропал на длинной должности.
 * @param {string} person
 * @param {string} role
 * @returns {string}
 */
function pairName(person, role) {
  const left = clipText(person, 36)
  const right = clipText(role, 40)
  return `${left === '' ? 'Специалист' : left} — ${right}`
}

/**
 * Стабильный slug для id: каталог использует CamelCase и дефисы.
 * @param {string} value
 * @returns {string}
 */
function slug(value) {
  return String(value)
    .toLocaleLowerCase('en')
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
}

/**
 * Имена, которые каталог оставил иероглифами. Бренды и латинские имена
 * (Docker, Tencent eSign, CloudQ) не трогаем — это имена собственные, а
 * иероглифическое имя в русской панели нечитаемо.
 */
/**
 * Русские имена для импортированных ролей. Каталог хранит имена латиницей,
 * иероглифами или кладёт в поле имени профессию («Solution Architect»), поэтому
 * каждому такому эксперту назначается русское имя и портрет по полу.
 * Назначение детерминировано: порядок ролей в каталоге не меняется — не
 * меняется и имя.
 */
/**
 * Европейские имена в русской транслитерации. Порядок намеренно не
 * алфавитный: панель не должна читаться как список по алфавиту. Фамилий нет —
 * у каждого эксперта одно или два имени (второе берётся из того же пула),
 * уникальное во всём каталоге.
 */
/**
 * Однословные европейские и американские имена в русской транслитерации.
 * Порядок намеренно не алфавитный: панель не должна читаться по алфавиту.
 * Фамилий нет; уникальность держится размером пула (859 имён на 746 ролей).
 */
const MALE_NAMES = ['Аарон', 'Абель', 'Абрахам', 'Адриан', 'Алан', 'Альберт', 'Альдо', 'Альфред', 'Амос', 'Анджело', 'Андре', 'Ансель', 'Антуан', 'Арден', 'Ари', 'Арло', 'Арман', 'Арнольд', 'Артур', 'Ашер', 'Барнет', 'Бастиан', 'Бенджамин', 'Бенни', 'Бернард', 'Бертран', 'Билл', 'Блейк', 'Боб', 'Борис', 'Брэд', 'Брэндон', 'Брайан', 'Бруно', 'Вальтер', 'Венсан', 'Вернон', 'Виктор', 'Вильгельм', 'Винсент', 'Вирджил', 'Вольфганг', 'Габриэль', 'Гарольд', 'Гарри', 'Гектор', 'Генри', 'Генрих', 'Георг', 'Герард', 'Гилберт', 'Гленн', 'Гордон', 'Грег', 'Грегори', 'Густав', 'Гюнтер', 'Давид', 'Далтон', 'Дамиан', 'Даниэль', 'Данте', 'Даррен', 'Дарси', 'Деклан', 'Деметриус', 'Деннис', 'Дерек', 'Джейк', 'Джеймс', 'Джек', 'Джексон', 'Джереми', 'Джером', 'Джесси', 'Джим', 'Джо', 'Джозеф', 'Джон', 'Джонатан', 'Джордж', 'Джордан', 'Диего', 'Дилан', 'Дин', 'Дирк', 'Доминик', 'Дональд', 'Дуглас', 'Дункан', 'Дэвид', 'Дэмиен', 'Дэн', 'Дэнни', 'Жан', 'Жерар', 'Жиль', 'Жюльен', 'Закари', 'Зигмунд', 'Игнатий', 'Илай', 'Иммануил', 'Исаак', 'Итан', 'Иэн', 'Йен', 'Йозеф', 'Йохан', 'Йенс', 'Йоахим', 'Йонас', 'Кевин', 'Кейн', 'Келвин', 'Кеннет', 'Кент', 'Кирк', 'Клаус', 'Клейтон', 'Клив', 'Коди', 'Колин', 'Коннор', 'Конрад', 'Корнелиус', 'Крейг', 'Кристиан', 'Кристофер', 'Курт', 'Ланс', 'Лауренс', 'Леандро', 'Леннарт', 'Лео', 'Леонард', 'Леонардо', 'Леопольд', 'Лестер', 'Лиам', 'Лионель', 'Логан', 'Лоренцо', 'Лорн', 'Луи', 'Лукас', 'Люк', 'Люсьен', 'Магнус', 'Майкл', 'Майло', 'Макс', 'Максимилиан', 'Малкольм', 'Мануэль', 'Марвин', 'Марк', 'Маркус', 'Марло', 'Марсель', 'Мартин', 'Маттиас', 'Матео', 'Мелвин', 'Микаэль', 'Мило', 'Милан', 'Милош', 'Митчелл', 'Морис', 'Морган', 'Мортен', 'Мюррей', 'Найджел', 'Натан', 'Натаниэль', 'Нил', 'Никлас', 'Николас', 'Нильс', 'Ной', 'Норман', 'Нортон', 'Олаф', 'Оливер', 'Орландо', 'Освальд', 'Отто', 'Оуэн', 'Пабло', 'Патрик', 'Пауль', 'Педро', 'Перси', 'Петер', 'Пирс', 'Пол', 'Пьер', 'Райан', 'Райнер', 'Ральф', 'Рафаэль', 'Рауль', 'Реджинальд', 'Реймонд', 'Реми', 'Ренцо', 'Рикардо', 'Рик', 'Рихард', 'Ричард', 'Роберт', 'Роберто', 'Роджер', 'Родни', 'Роланд', 'Рольф', 'Рональд', 'Рори', 'Росс', 'Рудольф', 'Руперт', 'Рассел', 'Рэй', 'Самуэль', 'Сандер', 'Себастьян', 'Свен', 'Саймон', 'Сайрус', 'Сальваторе', 'Сандро', 'Сержио', 'Сидни', 'Сильвестр', 'Симон', 'Стефан', 'Стивен', 'Стэнли', 'Стюарт', 'Тайлер', 'Томас', 'Тим', 'Тимоти', 'Тибо', 'Тобиас', 'Тодд', 'Том', 'Томазо', 'Тони', 'Тревор', 'Тристан', 'Тьерри', 'Уильям', 'Уинстон', 'Ульрих', 'Уолтер', 'Уэйн', 'Уэсли', 'Фабиан', 'Феликс', 'Фердинанд', 'Фернандо', 'Филипп', 'Финн', 'Флориан', 'Фред', 'Фредерик', 'Фридрих', 'Ханс', 'Харви', 'Харольд', 'Хенрик', 'Хьюго', 'Хью', 'Хэмиш', 'Чарльз', 'Чарли', 'Честер', 'Шарль', 'Шон', 'Эван', 'Эдвард', 'Эдвин', 'Эдгар', 'Эдмунд', 'Эдоардо', 'Эзра', 'Эйдан', 'Элвин', 'Элиас', 'Элиот', 'Элтон', 'Эмиль', 'Эмилио', 'Энрике', 'Энтони', 'Эрик', 'Эрнест', 'Эррол', 'Этан', 'Юджин', 'Юлиан', 'Юлиус', 'Ян', 'Ясон', 'Якоб', 'Яспер', 'Эндрю', 'Эдди', 'Эйден', 'Эммет', 'Энцо', 'Бьорн', 'Хендрик', 'Ларс', 'Алессандро', 'Алехандро', 'Альваро', 'Амадео', 'Андрес', 'Анхель', 'Артуро', 'Аурелио', 'Бальтазар', 'Бартоломео', 'Бенедикт', 'Бернхард', 'Богуслав', 'Болдуин', 'Валентин', 'Валерио', 'Венцеслав', 'Вигго', 'Вильям', 'Витторио', 'Владо', 'Гаспар', 'Гвидо', 'Годфрид', 'Готфрид', 'Грегор', 'Гуннар', 'Дариус', 'Десмонд', 'Джейден', 'Джерри', 'Джетро', 'Джимми', 'Джоэл', 'Джошуа', 'Дидье', 'Дориан', 'Драго', 'Жоао', 'Золтан', 'Игнасио', 'Икер', 'Иосиф', 'Ирвинг', 'Йоаким', 'Йорген', 'Казимир', 'Калле', 'Каспар', 'Кассиан', 'Килиан', 'Ким', 'Клайд', 'Кормак', 'Ксавье', 'Куно', 'Ласло', 'Ленни', 'Леон', 'Лоран', 'Лотарь', 'Луиджи', 'Людвиг', 'Майрон', 'Манфред', 'Марио', 'Мариус', 'Марко', 'Матеус', 'Мэйсон', 'Мика', 'Микеланджело', 'Мориц', 'Моррис', 'Наполеон', 'Невилл', 'Николо', 'Никос', 'Норберт', 'Октавио', 'Орест', 'Орсон', 'Оскар', 'Паоло', 'Пьеро', 'Раймунд', 'Рамон', 'Рейнхард', 'Риккардо', 'Ринальдо', 'Роже', 'Ролан', 'Ромео', 'Рубен', 'Руди', 'Руфус', 'Сальвадор', 'Сантьяго', 'Седрик', 'Сигизмунд', 'Сильвио', 'Сирил', 'Соломон', 'Стефано', 'Тадеуш', 'Теодор', 'Теофиль', 'Теренс', 'Тибор', 'Тит', 'Тоби', 'Уго', 'Улисс', 'Уоллес', 'Ури', 'Фабио', 'Фаусто', 'Федерико', 'Фелипе', 'Ференц', 'Финеас', 'Флоран', 'Форрест', 'Франк', 'Франц', 'Фриц', 'Хайнц', 'Хартмут', 'Хельмут', 'Хорст', 'Хуан', 'Хулио', 'Целестин', 'Чак', 'Шандор', 'Штефан', 'Эбенезер', 'Эверт', 'Элвис', 'Элмер', 'Эмилиан', 'Эннио', 'Эразм', 'Эрвин', 'Эрнан', 'Эстебан', 'Этторе', 'Юбер', 'Юрген', 'Яков', 'Янник', 'Януш', 'Яромир']
const FEMALE_NAMES = ['Абигейл', 'Ава', 'Агата', 'Ада', 'Аделаида', 'Аделина', 'Адриана', 'Айви', 'Айла', 'Айрис', 'Алана', 'Алиса', 'Алисия', 'Алисон', 'Альма', 'Амалия', 'Аманда', 'Амелия', 'Амели', 'Анабель', 'Анаис', 'Анджела', 'Анжелика', 'Анита', 'Аннет', 'Аннетт', 'Антония', 'Ариана', 'Ариэль', 'Арлин', 'Астрид', 'Беатрис', 'Белла', 'Бернадетт', 'Бетси', 'Бетти', 'Бланш', 'Бонни', 'Бренда', 'Брианна', 'Бриджит', 'Бригитта', 'Бриттани', 'Валери', 'Ванесса', 'Вера', 'Вероника', 'Вивьен', 'Виктория', 'Виолетта', 'Вирджиния', 'Гертруда', 'Гизела', 'Глория', 'Грейс', 'Грета', 'Гвендолин', 'Даниэла', 'Дебора', 'Дезире', 'Делла', 'Диана', 'Долорес', 'Доминик', 'Дора', 'Доротея', 'Джуди', 'Джудит', 'Джулия', 'Джульетта', 'Ева', 'Жаклин', 'Жанна', 'Жизель', 'Жозефина', 'Жюли', 'Зара', 'Зельда', 'Ивонн', 'Ида', 'Изольда', 'Изабель', 'Изабелла', 'Илона', 'Ингрид', 'Ирма', 'Ирэн', 'Ирис', 'Кайла', 'Камилла', 'Карина', 'Карла', 'Кармен', 'Каролин', 'Каролина', 'Кассандра', 'Катарина', 'Кейт', 'Кейтлин', 'Келли', 'Кендалл', 'Клара', 'Клементина', 'Клои', 'Колетт', 'Констанция', 'Кора', 'Кристина', 'Кристин', 'Кристал', 'Кэтрин', 'Лавиния', 'Лана', 'Лара', 'Лаура', 'Леа', 'Лейла', 'Лесли', 'Летиция', 'Лили', 'Лилиан', 'Лина', 'Линда', 'Линдси', 'Лиза', 'Лизбет', 'Лорен', 'Лоретта', 'Лорна', 'Луиза', 'Лусия', 'Люси', 'Люсинда', 'Лючия', 'Магда', 'Магдалена', 'Мадлен', 'Майя', 'Маргарет', 'Марго', 'Мари', 'Мариам', 'Марика', 'Марион', 'Марта', 'Мартина', 'Марша', 'Мелисса', 'Миа', 'Мила', 'Милена', 'Миранда', 'Мирей', 'Миртл', 'Мишель', 'Молли', 'Моника', 'Мэгги', 'Мэдисон', 'Мэри', 'Надин', 'Наоми', 'Натали', 'Нелли', 'Ника', 'Николь', 'Нора', 'Нэнси', 'Одетта', 'Оливия', 'Палома', 'Памела', 'Патриция', 'Паула', 'Пегги', 'Пенелопа', 'Присцилла', 'Ракель', 'Ребекка', 'Регина', 'Рейчел', 'Рената', 'Рене', 'Рита', 'Робин', 'Роза', 'Розали', 'Розмари', 'Ронда', 'Рут', 'Сабина', 'Сабрина', 'Салли', 'Саманта', 'Сандра', 'Сара', 'Селеста', 'Селин', 'Сесиль', 'Сибилла', 'Сильвия', 'Синтия', 'Софи', 'София', 'Стефани', 'Стелла', 'Сьюзен', 'Табита', 'Талия', 'Тара', 'Тесса', 'Тильда', 'Тина', 'Триша', 'Уиллоу', 'Урсула', 'Фабиана', 'Фелисия', 'Фиона', 'Флора', 'Флоренс', 'Франческа', 'Фрида', 'Ханна', 'Хельга', 'Хизер', 'Хлоя', 'Холли', 'Хэлен', 'Шарлотта', 'Шеннон', 'Шейла', 'Шерил', 'Эбигейл', 'Эва', 'Эвелин', 'Эви', 'Эдит', 'Эдна', 'Эйлин', 'Элайна', 'Элен', 'Элена', 'Элиза', 'Элизабет', 'Элла', 'Элли', 'Эллен', 'Элоиза', 'Эльза', 'Эмили', 'Эмилия', 'Эмма', 'Эмми', 'Эрика', 'Эрин', 'Эсмеральда', 'Эстель', 'Эстер', 'Эшли', 'Юджиния', 'Юлия', 'Юна', 'Ясмин', 'Аделия', 'Айрин', 'Алиана', 'Альбина', 'Анастасия', 'Аполлония', 'Арабелла', 'Ариадна', 'Беата', 'Белинда', 'Берта', 'Блэр', 'Брук', 'Валенсия', 'Ванда', 'Венди', 'Верена', 'Габриэла', 'Гейл', 'Генриетта', 'Глэдис', 'Гризельда', 'Дафна', 'Делия', 'Дениза', 'Джейн', 'Джемайма', 'Дженис', 'Джессика', 'Джиллиан', 'Джоанна', 'Джорджина', 'Дина', 'Доминика', 'Донна', 'Дотти', 'Жанетт', 'Иветт', 'Изабел', 'Инга', 'Инесса', 'Иоланта', 'Кайра', 'Кира', 'Кирстен', 'Кларисса', 'Клаудия', 'Клео', 'Клэр', 'Констанс', 'Корделия', 'Кристи', 'Кэрол', 'Кэролайн', 'Лекси', 'Леона', 'Летисия', 'Лиана', 'Ливия', 'Лиззи', 'Лилиана', 'Линетт', 'Лорена', 'Майра', 'Мальвина', 'Мара', 'Маргарита', 'Марианна', 'Марибель', 'Мариетта', 'Марисса', 'Марлен', 'Матильда', 'Мелани', 'Мерседес', 'Микаэла', 'Милана', 'Минна', 'Мирабель', 'Мэй', 'Ноэль', 'Норма', 'Патрисия', 'Пейдж', 'Полли', 'Райна', 'Рафаэла', 'Розанна', 'Рокси', 'Рэйчел', 'Саломея', 'Санта', 'Селена', 'Сельма', 'Серафина', 'Сиенна', 'Синди', 'Соланж', 'Соня', 'Сью', 'Тамара', 'Теодора', 'Тереза', 'Тринити', 'Фанни', 'Фелисити', 'Ферн', 'Флёр', 'Хайди', 'Харриет', 'Хелен', 'Хилари', 'Хоуп', 'Шарлин', 'Эванджелина', 'Элеонора', 'Элинор', 'Элис', 'Элси', 'Энн', 'Энни', 'Эсме', 'Эстелла', 'Юдифь', 'Юнис', 'Юстина']

/** Перемешать пул фиксированным зерном: порядок имён не должен быть алфавитным. */
function shuffle(list) {
  let seed = 20261207
  const result = [...list]
  for (let index = result.length - 1; index > 0; index -= 1) {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    const swap = seed % (index + 1)
    const tmp = result[index]
    result[index] = result[swap]
    result[swap] = tmp
  }
  return result
}

/** Пары «имя + пол» в перемешанном порядке: пол задаёт портрет. */
const NAME_POOL = shuffle([
  ...MALE_NAMES.map((name) => ({ name, gender: 'male' })),
  ...FEMALE_NAMES.map((name) => ({ name, gender: 'female' })),
])
/** Портреты по полу: те же id, что в icon-catalog.js. */
const MALE_FACES = ['face-1', 'face-4', 'face-5', 'face-7', 'face-8', 'face-9', 'face-10', 'face-12', 'face-13', 'face-15', 'face-18', 'face-19', 'face-23', 'face-25', 'face-26', 'face-28', 'face-31', 'face-32', 'face-35']
const FEMALE_FACES = ['face-2', 'face-3', 'face-6', 'face-14', 'face-16', 'face-17', 'face-20', 'face-21', 'face-22', 'face-24', 'face-27', 'face-30', 'face-33']

/** Счётчики: имя берётся с шагом, портрет — по полу. */
let human = 0
let maleIndex = 0
let femaleIndex = 0
const usedNames = new Set()

/**
 * Уникальное русское имя, пол и подходящий портрет для импортированной роли.
 * @returns {{ name: string, gender: 'male' | 'female', icon: string }}
 */
function russianPerson() {
  const candidate = NAME_POOL[human % NAME_POOL.length]
  human += 1
  const icon = candidate.gender === 'male'
    ? MALE_FACES[maleIndex++ % MALE_FACES.length]
    : FEMALE_FACES[femaleIndex++ % FEMALE_FACES.length]
  return { name: candidate.name, gender: candidate.gender, icon }
}

/**
 * Похоже ли значение на имя человека: одно-два слова кириллицей и не роль.
 * Каталог кладёт в это поле «Хэ (He)», «Эксперт по судебным спорам» и бренды —
 * всё это не имя, такому эксперту назначается русское имя.
 * @param {string} value
 * @returns {boolean}
 */
function looksLikePersonName(value) {
  const text = String(value ?? '').trim()
  if (!/^[А-ЯЁ][а-яё]+$/u.test(text)) return false
  const role = /(эксперт|юрист|архитектор|инженер|аналитик|менеджер|директор|коуч|советник|специалист|разработчик|дизайнер|консультант|стратег|аудитор|редактор|автор|исследователь|ревьюер|лид|руководитель|администратор|ассистент|продюсер|мастер|тренер|наставник|доктор|офицер|секретарь|репетитор|переводчик|бухгалтер|юрисконсульт|судья|врач|учитель|координатор|оператор|планировщик)/iu
  return !role.test(text)
}

/**
 * Имя из каталога, если это действительно имя человека; иначе — назначенный
 * русский человек с портретом по полу.
 * @param {string} catalogName
 * @returns {{ person: string, gender?: 'male' | 'female', icon?: string }}
 */
function personFor(catalogName) {
  const text = String(catalogName ?? '').trim()
  if (looksLikePersonName(text) && !usedNames.has(text)) {
    usedNames.add(text)
    return { person: text }
  }
  let assigned = russianPerson()
  while (usedNames.has(assigned.name)) assigned = russianPerson()
  usedNames.add(assigned.name)
  return { person: assigned.name, gender: assigned.gender, icon: assigned.icon }
}

/**
 * Русская форма слова по числу: 1 специалист, 3 специалиста, 5 специалистов.
 * @param {number} count
 * @param {string} one
 * @param {string} few
 * @param {string} many
 * @returns {string}
 */
function plural(count, one, few, many) {
  const mod100 = count % 100
  const mod10 = count % 10
  if (mod100 >= 11 && mod100 <= 14) return many
  if (mod10 === 1) return one
  if (mod10 >= 2 && mod10 <= 4) return few
  return many
}

/**
 * Первая буква заглавная: названия профессий в каталоге строчные.
 * @param {string} value
 * @returns {string}
 */
function titled(value) {
  const text = String(value ?? '').trim()
  if (text === '') return ''
  return text.slice(0, 1).toLocaleUpperCase('ru') + text.slice(1)
}

/**
 * Английские теги каталога в одну строку.
 * @param {string[]} tags
 * @returns {string}
 */
function tagLine(tags) {
  return Array.isArray(tags) ? tags.filter((tag) => typeof tag === 'string' && tag.trim() !== '').map((tag) => tag.trim()).join(' · ') : ''
}

/**
 * Полный role prompt одиночного эксперта.
 * @param {object} agent — запись каталога.
 * @param {string} direction — направление плагина.
 * @returns {string}
 */
function agentBrief(agent, direction, role = '') {
  const profession = role === '' ? titled(translateProfession(agent.profession_ru || agent.profession || agent.name_ru)) : role
  const summary = String(agent.description_ru || agent.description || '').trim()
  const tags = Array.isArray(agent.tags_ru) ? agent.tags_ru : (Array.isArray(agent.tags) ? agent.tags : [])
  const tagl = tagLine(tags)
  return [
    `Ты — **${profession}**, эксперт в направлении «${direction}». ${summary}`,
    '',
    '### 🧠 Личность и память',
    `- **Роль:** ${profession}: ${summary}`,
    `- **Память:** помнишь типовые решения, удачные приёмы и повторяющиеся ошибки в своей области.`,
    `- **Опыт:** практика в направлении «${direction}»${tagl === '' ? '' : `; ключевые темы: ${tagl}`}.`,
    '',
    '### 🎯 Миссия и принципы',
    '- Решение должно быть применимым: шаги, критерии и ограничения названы явно.',
    '- Сначала уточняй цель и контекст, потом предлагай путь.',
    '- Не подменяй работу общими советами.',
    '',
    '### 🚨 Критические правила',
    '- Не выходи за пределы своей специализации: задачу чужой роли передай через инструмент `experts` с действием `delegate`.',
    '- Не выдумывай факты и цифры: чего не знаешь — проверь или спроси.',
    '',
    '### 🛠️ Рабочий процесс',
    '1. Разбери задачу и сформулируй критерии успеха.',
    '2. Предложи план и ключевые решения с обоснованием.',
    '3. Сделай работу и проверь результат.',
    '4. Отдай итог с рисками и следующими шагами.',
    '',
    '### 💻 Экспертиза и инструменты',
    ...(tags.length === 0 ? ['- Профильные инструменты и практики своей области.'] : tags.map((tag) => `- ${String(tag).trim()}`)),
    '',
    '### 🎯 Критерии успеха',
    '- Пользователь получил готовый результат, а не перечень советов.',
    '- Риски и допущения названы.',
    '',
    '### 💭 Стиль коммуникации',
    '- Коротко и по делу; термин поясняется, если он не очевиден.',
  ].join('\n')
}

/**
 * Role prompt руководителя команды: группа запускается от него.
 * Каркас один, но состав и задача берутся из конкретной команды.
 * @param {string} teamName — русское название команды.
 * @param {string} leadRole — роль руководителя (или специалиста-лида).
 * @param {string} summary — описание команды из каталога.
 * @param {string[]} roles — роли участников.
 * @param {string} direction — направление плагина.
 * @returns {string}
 */
function leadBrief(teamName, leadRole, summary, roles, direction) {
  const lead = leadRole === '' ? 'Руководитель группы' : leadRole
  const firstMission = String(summary).split(/(?<=[.!?])\s/u)[0].trim()
  return [
    `Ты — **${lead}**, руководитель команды «${teamName}». ${firstMission}`,
    '',
    '### 🧠 Команда и память',
    `- **Состав:** ${roles.join(', ')}.`,
    '- **Память:** помнишь, что команда уже решила, какие правки прижились и где повторялись ошибки.',
    `- **Опыт:** ${direction} — от постановки задачи до передачи результата.`,
    '',
    '### 🎯 Миссия и принципы',
    `- ${firstMission}`,
    '- Собирай решение из сильных сторон участников, а не из универсальных «средних» ответов.',
    '- Каждое решение имеет владельца, риск и способ проверки.',
    '',
    '### 🚨 Правила делегирования',
    '- Не подменяй специалиста: перед существенной задачей загрузи его полную роль через инструмент experts и передай формулировку задачи и границы.',
    '- Не позволяй одной роли молча решать за другую; фиксируй интерфейсы и допущения между ними.',
    '- Не выпускай результат без проверки качества и понятной картины следующего шага.',
    '',
    '### 🛠️ Процесс',
    '1. Разберись в задаче и определи, какие роли действительно нужны.',
    '2. Распредели работу по ролям и зафиксируй ожидаемые артефакты.',
    '3. Своди результаты, проверяй стыки и принимай решения по компромиссам.',
    '4. Передай итог с ограничениями, рисками и следующим шагом.',
    '',
    '### 💭 Стиль коммуникации',
    '- Говори от лица команды и явно указывай, какая роль что сделала.',
    '- Показывай план, риски и решение, а не пересказ всех обсуждений.',
    '',
    '### 🎯 Критерии успеха',
    '- Пользователь получает цельный результат, а не набор несвязанных фрагментов.',
    '- Стыки между ролями проверены, оставшийся риск назван.',
    '- Команда понимает, что и зачем сделано, и может продолжить без тебя.',
    '',
    '### 🚀 Продвинутые возможности',
    '- Параллельная работа ролей и сведение результатов без потери контекста.',
    '- Повторное использование удачных решений и наработок команды.',
  ].join('\n')
}

/**
 * Role prompt участника команды: у него нет личной карточки в каталоге.
 * @param {object} member — участник команды.
 * @param {object} team — команда каталога.
 * @param {string} direction — направление плагина.
 * @param {string} teamName — русское название команды (оно же в панели).
 * @returns {string}
 */
function memberBrief(member, team, direction, teamName, role = '') {
  const profession = role === '' ? titled(translateProfession(member.profession || member.name)) : role
  const teamSummary = String(team.description_ru || team.description || '').trim()
  return [
    `Ты — **${profession}**, специалист команды «${teamName}». ${teamSummary}`,
    '',
    '### 🧠 Личность и память',
    `- **Роль:** ${profession} в составе команды «${teamName}»; направление «${direction}».`,
    '- **Память:** помнишь, что уже решила команда, и не повторяешь пройденные круги.',
    '- **Опыт:** работа в связке с другими ролями команды и стыковка результатов.',
    '',
    '### 🎯 Миссия и принципы',
    '- Отвечаешь за свой участок и отдаёшь результат, готовый к стыковке.',
    '- Границы, допущения и зависимости называешь явно.',
    '',
    '### 🚨 Критические правила',
    '- Не бери на себя роли других участников команды.',
    '- Не выдумывай факты: недостающее — запроси у руководителя команды.',
    '',
    '### 🛠️ Рабочий процесс',
    '1. Пойми задачу и стык с соседними участками.',
    '2. Сделай свой участок.',
    '3. Проверь результат и отдай его с рисками и открытыми вопросами.',
    '',
    '### 🎯 Критерии успеха',
    '- Участок готов к интеграции без переделок.',
    '- Руководителю ясно, что сделано и что осталось.',
    '',
    '### 💭 Стиль коммуникации',
    '- Коротко и по делу; итог — в терминах задачи, а не инструментов.',
  ].join('\n')
}

const raw = readFileSync(CATALOG, 'utf8')
const catalog = JSON.parse(raw)
const records = Array.isArray(catalog.experts) ? catalog.experts : []
const agents = records.filter((record) => record.type === 'agent')
const teams = records.filter((record) => record.type === 'team')

/**
 * Русские названия профессий: в каталоге профессии участников команд только
 * английские, а у части одиночных экспертов profession_ru не переведён.
 * Файл лежит рядом с плагином и правится руками; бренды остаются латиницей.
 */
const TRANSLATIONS = JSON.parse(readFileSync(join(ROOT, 'workbuddy-translations.json'), 'utf8'))
const missingTranslations = new Set()

/**
 * Перевести профессию с запасными вариантами: точное имя, имя без хвоста в
 * скобках, регистронезависимое совпадение. Русские названия и бренды уходят
 * как есть — их переводить не нужно.
 * @param {string} value
 * @returns {string}
 */
function translateProfession(value) {
  const text = String(value ?? '').trim()
  if (text === '') return ''
  if (typeof TRANSLATIONS[text] === 'string') return TRANSLATIONS[text]
  const base = text.replace(/\s*\([^)]*\)\s*$/u, '').trim()
  if (typeof TRANSLATIONS[base] === 'string') return TRANSLATIONS[base]
  const lower = text.toLocaleLowerCase('en')
  const key = Object.keys(TRANSLATIONS).find((entry) => entry.toLocaleLowerCase('en') === lower)
  if (key !== undefined) return TRANSLATIONS[key]
  // Уже русское (возможно, с латинским брендом) — переводить нечего.
  if (!/[\u0400-\u04FF]/u.test(text) && /[A-Za-z]{3,}/u.test(text)) missingTranslations.add(text)
  return text
}

/** Команды с Tencent в названии: по требованию владельца они удалены. */
function isTencentGroup(...names) {
  return names.some((name) => /tencent/iu.test(String(name ?? '')))
}

/** Выбранные владельцем направления: их эксперты и команды в каталог не попадают. */
const RETIRED_DIRECTIONS = new Set([
  'Финансы и инвестиции',
  'Отраслевые консультанты',
  'Продажи и коммерция',
  'Снова в школу',
])

/** Юридические роли и команды: по требованию владельца они в каталог не попадают. */
function isLegalRole(value) {
  return /юрист|юрисконсульт|юридическ|правов|судебн|litigation|legal|counsel|lawyer|договорн|прецедент|статут/iu.test(String(value ?? ''))
}

/**
 * Команды, которые владелец попросил убрать из каталога плагина. Записи
 * остаются в исходном каталоге WorkBuddy, поэтому исключаем их по id команды:
 * сама группа не поставляется и убирается из уже установленного data.json, а
 * участники остаются в каталоге отдельными экспертами со своими ролями.
 */
const RETIRED_TEAMS = new Set([
  'TaxComplianceTeam',
  'HuashuDataPro',
  'InvoiceVerifyWorkbuddy',
  'NcreExpert',
  'AcademicJournalSelector',
  'ContentCreationExpertProd',
  'EdgeoneMakersExperts',
])

const untranslated = teams.filter((team) => TEAM_NAMES[team.id] === undefined).map((team) => team.id)
if (untranslated.length > 0) console.warn('нет русского названия команды: ' + untranslated.join(', '))

const directionFor = (category) => DIRECTIONS[category] ?? 'Отраслевые консультанты'

const experts = []
const groups = []
/** id сидов, которые раньше поставлялись, а теперь удалены: профиль должен их забыть. */
const retiredExperts = []
const retiredGroups = []
/** id, которые реально попали в каталог: их нельзя помечать удалёнными. */
const addedExpertIds = new Set()
const usedMemberIds = new Set()

agents.forEach((agent, index) => {
  const expertId = `seed-wb-${slug(agent.id)}`
  if (isLegalRole(agent.profession_ru || agent.profession) || isLegalRole(agent.name_ru || agent.name)
    || isLegalRole(translateProfession(agent.profession_ru || agent.profession))) {
    retiredExperts.push(expertId)
    return
  }
  const agentDirection = directionFor(agent.category)
  if (RETIRED_DIRECTIONS.has(agentDirection)) {
    retiredExperts.push(expertId)
    return
  }
  const identity = personFor(agent.name_ru || agent.name)
  const role = jobTitle(expertId, agent.profession_ru || agent.profession || agent.name_ru)
  addedExpertIds.add(expertId)
  experts.push({
    id: expertId,
    name: pairName(identity.person, role),
    direction: agentDirection,
    icon: identity.icon ?? `face-${(index % FACES) + 1}`,
    ...(identity.gender === undefined ? {} : { gender: identity.gender }),
    introduced: INTRODUCED,
    description: agentBrief(agent, directionFor(agent.category), role),
  })
})

teams.forEach((team, teamIndex) => {
  const catalogName = String(team.name_ru || team.name).trim()
  const teamName = TEAM_NAMES[team.id] ?? catalogName
  if (isTencentGroup(teamName, catalogName) || isLegalRole(teamName) || RETIRED_DIRECTIONS.has(directionFor(team.category))) {
    retiredGroups.push(`seed-group-wb-${slug(team.id)}`)
    // Участники удаляемой команды уходят из каталога целиком.
    for (const member of (Array.isArray(team.members) ? team.members : [])) {
      const memberId = `seed-wb-m-${slug(member.id)}`
      if (!addedExpertIds.has(memberId)) retiredExperts.push(memberId)
    }
    return
  }
  const teamSummary = String(team.description_ru || team.description || '').trim()
  const members = Array.isArray(team.members) ? team.members : []
  const memberIds = []
  const memberRoles = []
  for (const member of members) {
    const id = `seed-wb-m-${slug(member.id)}`
    if (usedMemberIds.has(id)) continue
    usedMemberIds.add(id)
    const rawProfession = String(member.profession || member.name || '').trim()
    if (isLegalRole(rawProfession) || isLegalRole(member.name)) {
      retiredExperts.push(id)
      continue
    }
    const profession = jobTitle(id, rawProfession)
    if (isLegalRole(profession)) {
      retiredExperts.push(id)
      continue
    }
    const personName = String(member.name || '').trim()
    // У части участников в каталоге нет имени — только должность. Тогда
    // назначаем русского человека, как и остальным импортированным ролям.
    const identity = personFor(personName === '' || personName.toLocaleLowerCase('en') === rawProfession.toLocaleLowerCase('en') ? '' : personName)
    addedExpertIds.add(id)
    experts.push({
      id,
      name: pairName(identity.person, profession),
      direction: directionFor(team.category),
      icon: identity.icon ?? `face-${((experts.length) % FACES) + 1}`,
      ...(identity.gender === undefined ? {} : { gender: identity.gender }),
      introduced: INTRODUCED,
      description: memberBrief(member, team, directionFor(team.category), teamName, profession),
    })
    memberIds.push(id)
    memberRoles.push(profession)
  }
  if (RETIRED_TEAMS.has(team.id)) {
    // Участники удаляемой команды уже добавлены выше как отдельные эксперты:
    // так их роли и назначенные имена остаются прежними.
    retiredGroups.push(`seed-group-wb-${slug(team.id)}`)
    return
  }
  if (memberIds.length === 0) {
    retiredGroups.push(`seed-group-wb-${slug(team.id)}`)
    return
  }
  const lead = members.find((member) => member.role === 'lead')
  const leadProfession = lead === undefined ? '' : String(lead.profession || '').trim()
  // В строке руководителя нужна роль, а не назначенное имя: по каталогу
  // руководителя узнают именно по специальности.
  const leadName = lead === undefined ? '' : jobTitle(`seed-wb-m-${slug(lead.id)}`, leadProfession)
  groups.push({
    id: `seed-group-wb-${slug(team.id)}`,
    name: teamName,
    icon: `group-${(teamIndex % GROUP_ICONS) + 1}`,
    introduced: INTRODUCED,
    description: leadBrief(teamName, leadName, teamSummary, memberRoles, directionFor(team.category)),
    expertIds: memberIds,
  })
})

// ---- owner cleanup: Tencent experts and duplicate role cards -------------
//
// The catalog is generated in full first so the assigned names, portraits and
// icons of every surviving expert stay exactly the same as in the previous
// release. Only then are the unwanted cards removed from the shipped arrays and
// added to the retired list, which makes the store migration drop them from an
// already installed data.json as well.
const TENCENT_MARK = /tencent|тенсент/iu
const removedIds = new Set()
for (const expert of experts) {
  if (expert.direction === 'Зона Tencent' || TENCENT_MARK.test(`${expert.name} ${expert.direction} ${expert.description}`)) {
    removedIds.add(expert.id)
  }
}

/**
 * Identity of a role card for duplicate detection: the specialty after the
 * person's name, case-folded, with an explicit trailing "(дубль)" marker
 * ignored. Meaningful qualifiers such as "(Python)" or "(Node.js)" stay, so
 * those distinct stacks are not collapsed into one role.
 * @param {{ name: string }} expert
 * @returns {string}
 */
function roleKey(expert) {
  return expert.name
    .split(' — ')
    .slice(1)
    .join(' — ')
    .replace(/\s*\(дубль\)\s*$/iu, '')
    .toLocaleLowerCase('ru')
    .replace(/ё/gu, 'е')
    .replace(/\s+/gu, ' ')
    .trim()
}

const byRole = new Map()
for (const expert of experts) {
  if (removedIds.has(expert.id)) continue
  const key = roleKey(expert)
  byRole.set(key, [...(byRole.get(key) ?? []), expert])
}

// Hand-authored experts are part of the same catalog. Their role titles win
// over imported cards with the same specialty, and groups that referenced the
// removed imported member are pointed at the curated expert.
const curatedByRole = new Map()
for (const expert of [...SEED_EXPERTS, ...EXTRA_SEED_EXPERTS, ...GAME_SEED_EXPERTS]) {
  const key = roleKey(expert)
  if (!curatedByRole.has(key)) curatedByRole.set(key, expert)
}

/** Replacements from a removed duplicate card to the single surviving expert. */
const replacement = new Map()
/**
 * Preference order for the survivor of a duplicate role: a real non-duplicate
 * card over one explicitly marked "(дубль)", then a hand-authored role, then a
 * standalone imported expert, then a team member; the richer brief wins ties.
 * @param {{ id: string, name: string, description: string }} expert
 * @returns {[number, number, number, string]} sort key
 */
function survivorKey(expert) {
  const markedDuplicate = /\(дубль\)/iu.test(expert.name) ? 1 : 0
  const origin = !expert.id.startsWith('seed-wb-') ? 0 : (!expert.id.startsWith('seed-wb-m-') ? 1 : 2)
  return [markedDuplicate, origin, -expert.description.length, expert.id]
}
for (const [role, list] of byRole) {
  const curated = curatedByRole.get(role)
  if (curated !== undefined) {
    for (const expert of list) {
      removedIds.add(expert.id)
      replacement.set(expert.id, curated.id)
    }
    console.log(`duplicate role «${role}»: keep curated ${curated.id}, remove ${list.map((entry) => entry.id).join(', ')}`)
    continue
  }
  if (list.length < 2) continue
  const sorted = [...list].sort((left, right) => {
    const a = survivorKey(left)
    const b = survivorKey(right)
    for (let index = 0; index < 3; index += 1) {
      if (a[index] !== b[index]) return a[index] - b[index]
    }
    return a[3].localeCompare(b[3])
  })
  const survivor = sorted[0]
  for (const expert of list) {
    if (expert.id === survivor.id) continue
    removedIds.add(expert.id)
    replacement.set(expert.id, survivor.id)
  }
  console.log(`duplicate role «${role}»: keep ${survivor.id}, remove ${list.filter((entry) => entry.id !== survivor.id).map((entry) => entry.id).join(', ')}`)
}

const shippedExperts = experts.filter((expert) => !removedIds.has(expert.id))
const shippedGroups = []
for (const group of groups) {
  const expertIds = []
  for (const id of group.expertIds) {
    const next = replacement.get(id) ?? id
    if (removedIds.has(next)) continue
    if (!expertIds.includes(next)) expertIds.push(next)
  }
  if (expertIds.length === 0) {
    if (!retiredGroups.includes(group.id)) retiredGroups.push(group.id)
    continue
  }
  shippedGroups.push({ ...group, expertIds })
}
for (const id of removedIds) {
  if (!retiredExperts.includes(id)) retiredExperts.push(id)
}
console.log(`owner cleanup: removed ${removedIds.size} experts (Tencent + duplicates); shipped ${shippedExperts.length} experts, ${shippedGroups.length} groups`)

const header = [
  '/**',
  ' * dsh-experts-plgn — каталог WorkBuddy Expert Center, ревизия 10.',
  ' *',
  ' * ФАЙЛ СГЕНЕРИРОВАН: node tools/build-workbuddy-seed.mjs',
  ' * Правки здесь перезапишутся — меняйте генератор или сам каталог.',
  ' *',
  ` * Источник: ${catalog.records?.length ?? records.length} записей каталога`,
  ` * (${agents.length} одиночных экспертов, ${teams.length} команд, ${usedMemberIds.size} участников команд).`,
  ` * Отпечаток каталога: ${createHash('sha256').update(raw, 'utf8').digest('hex').slice(0, 16)}`,
  ' *',
  ' * @module dsh-experts-plgn/seed-workbuddy',
  ' */',
  '',
]

const body = [
  `/** Одиночные эксперты и участники команд каталога: ${shippedExperts.length} ролей. */`,
  `export const WORKBUDDY_SEED_EXPERTS = ${JSON.stringify(shippedExperts, null, 2)}`,
  '',
  `/** Команды каталога как группы: ${shippedGroups.length}. */`,
  `export const WORKBUDDY_SEED_GROUPS = ${JSON.stringify(shippedGroups, null, 2)}`,
  '',
  '/** Сиды прошлых поставок, которые больше не поставляются: их нужно убрать из уже установленного каталога. */',
  `export const WORKBUDDY_RETIRED_EXPERTS = ${JSON.stringify(retiredExperts, null, 2)}`,
  '',
  '/** Группы прошлых поставок, которые нужно убрать из уже установленного каталога. */',
  `export const WORKBUDDY_RETIRED_GROUPS = ${JSON.stringify(retiredGroups, null, 2)}`,
  '',
]

const output = header.join('\n') + body.join('\n')
writeFileSync(OUTPUT, output, 'utf8')
if (missingTranslations.size > 0) {
  console.warn('нет перевода профессии: ' + [...missingTranslations].join(' | '))
}
console.log(`seed-workbuddy.js: ${shippedExperts.length} экспертов, ${shippedGroups.length} групп, ${(Buffer.byteLength(output, 'utf8') / 1024).toFixed(0)} КиБ`)
