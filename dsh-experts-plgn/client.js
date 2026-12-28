/**
 * dsh_experts_plgn — Client half.
 *
 * Adds «Эксперты» to the shell's global panel list (`sidebar.panellist`) and its
 * page to the keyed `main` slot. The page is a normal Host-consistent surface:
 * theme tokens only, its own controls (no Harness Client package imports), text
 * through the Client locale service, and no DOM outside the slot.
 *
 * The catalog itself lives on the Host; this module talks to
 * `POST /api/dsh-experts-plgn/rpc` and keeps no second copy. The only local
 * state is the current view (tab, filters) and an open dialog.
 */

window.__ModuleLoader__.load({
  id: 'dsh_experts_plgn',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    /** `react-dom` is an allowed browser module; `null` disables the portal path. */
    let createPortal = null
    try {
      const ReactDOM = require('react-dom')
      if (typeof ReactDOM.createPortal === 'function') createPortal = ReactDOM.createPortal
    } catch (error) {
      console.warn('[dsh_experts_plgn] react-dom unavailable, the role menu renders inline:', error)
    }

    /** Sidebar entry id and `main` slot key. One string ties both seats. */
    const PANEL_ID = 'experts'
    /** Order among global panel rows: after WorkBuddy (2), before Schedule (10). */
    const PANEL_ORDER = 5
    /** Locale namespace for every user-visible string. */
    const NS = 'experts.panel'
    /** Exact bridge path, resolved against the page base so mounts keep working. */
    const RPC_PATH = 'api/dsh-experts-plgn/rpc'

    /**
     * One small client-side event bus shared by the panel, the composer picker
     * and the settings page. A catalog or selection change in one surface bumps
     * it so the other surfaces refetch their view instead of showing stale data.
     */
    const catalogBus = {
      listeners: new Set(),
      bump() {
        for (const listener of [...this.listeners]) {
          try {
            listener()
          } catch (error) {
            console.warn('[dsh_experts_plgn] catalog listener failed:', error)
          }
        }
      },
      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      },
    }

    /**
     * People the role picker has already loaded, keyed by catalog name. A card
     * recorded before the Host started sending the assigner row still names the
     * head of the group; the portrait is looked up here so that name is never
     * left faceless next to the executor.
     */
    const peopleIndex = new Map()
    const peopleListeners = new Set()

    /** @param {unknown} experts */
    function rememberPeople(experts) {
      if (!Array.isArray(experts)) return
      let changed = false
      for (const entry of experts) {
        if (entry === null || typeof entry !== 'object') continue
        const name = typeof entry.name === 'string' ? entry.name : ''
        if (name === '') continue
        const known = peopleIndex.get(name)
        const icon = String(entry.icon ?? '')
        const direction = String(entry.direction ?? '')
        if (known !== undefined && known.icon === icon && known.direction === direction) continue
        peopleIndex.set(name, { icon, direction })
        changed = true
      }
      if (!changed) return
      for (const listener of [...peopleListeners]) {
        try {
          listener()
        } catch {
          // A card that fails to repaint must not break the rest of the page.
        }
      }
    }

    /** @param {string} name @returns {{ icon: string, direction: string } | null} */
    function personFor(name) {
      return peopleIndex.get(name) ?? null
    }

    /** Repaint a card when the people index arrives after it was mounted. */
    function usePeopleVersion() {
      const [, setVersion] = React.useState(0)
      React.useEffect(() => {
        const listener = () => { setVersion((version) => version + 1) }
        peopleListeners.add(listener)
        return () => { peopleListeners.delete(listener) }
      }, [])
    }

    const COPY = {
      ru: {
        'panel.label': 'Эксперты',
        'panel.title': 'Эксперты',
        'panel.subtitle': 'Каталог специалистов и команд: найдите эксперта под задачу или соберите группу.',
        'role.button': 'Эксперты',
        'role.menuTitle': 'Роль для этого диалога',
        'role.menuHint': 'Выбор применяется к следующему сообщению. Уже начатый ответ не меняется.',
        'role.search': 'Поиск эксперта или группы',
        'role.noDirection': 'Без направления',
        'role.experts': 'Эксперты',
        'role.groups': 'Группы',
        'role.teams': 'Команды',
        'role.noResultsTab': 'В этой вкладке ничего не найдено',
        'role.clear': 'Без роли',
        'role.clearHint': 'Обычный ассистент',
        'role.empty': 'Все роли отключены',
        'role.emptyHint': 'Включите нужных экспертов в настройках: «Эксперты» → «Роли экспертов».',
        'role.noResults': 'Ничего не найдено',
        'role.selectedAria': 'Выбрана роль «{name}». Нажмите, чтобы сменить.',
        'role.openAria': 'Выбрать эксперта или группу для этого диалога',
        'role.loading': 'Загружаем роли…',
        'tool.working': 'Отмечаю исполнителя…',
        'tool.works': 'работает',
        'tool.here': 'в этом диалоге',
        'tool.hereMale': 'сам, в этом диалоге',
        'tool.hereFemale': 'сама, в этом диалоге',
        'tool.subagent': 'субагент',
        'tool.team': 'команда',
        'tool.finished': 'работа завершена',
        'tool.finishedMale': 'закончил работу',
        'tool.finishedFemale': 'закончила работу',
        'tool.inProgress': 'в работе',
        'tool.result': 'итог работы',
        'tool.notStarted': 'запуск не удался',
        'tool.task': 'задача',
        'tool.checkpoint': 'промежуточный итог',
        'tool.assignedBy': 'постановщик: {from}',
        'tool.returned': 'задача возвращена со статусом — {status}',
        'tool.lead': 'руководитель',
        'tool.statusDone': 'выполнено',
        'tool.statusAborted': 'прервано',
        'tool.statusError': 'ошибка',
        'tool.statusTokens': 'исчерпан лимит',
        'tool.statusRefusal': 'отказ',
        'toast.region': 'Уведомления исполнителей',
        'toast.checkpoint': 'Промежуточный итог',
        'toast.close': 'Закрыть уведомление',
        'role.error': 'Не удалось загрузить роли: {message}',
        'role.members': 'Участников: {n}',
        'settings.label': 'Эксперты',
        'settings.title': 'Роли экспертов',
        'settings.subtitle': 'Включайте и выключайте экспертов и группы для кнопки ролей в окне диалога. Отключённые роли остаются в каталоге и в составе групп. Общий переключатель памяти ниже включает или выключает память и самообучение сразу для всех экспертов и команд.',
        'settings.openCatalog': 'Открыть каталог',
        'settings.experts': 'Эксперты',
        'settings.groups': 'Группы',
        'settings.search': 'Поиск по каталогу',
        'settings.enabledOf': 'Включено: {enabled} из {total}',
        'settings.toggleAria': 'Показывать «{name}» в окне диалога',
        'settings.memoryGlobal': 'Память экспертов между сессиями',
        'settings.memoryGlobalHint': 'Один переключатель на весь плагин: включён — все эксперты и команды запоминают и самообучаются после хода, выключен — не запоминает никто. Уже накопленные заметки сохраняются.',
        'settings.memoryGlobalAria': 'Хранить память экспертов и самообучаться между сессиями',
        'settings.empty': 'Пока нет записей',
        'settings.loading': 'Загружаем каталог…',
        'settings.error': 'Не удалось сохранить настройку: {message}',
        'settings.hidden': 'выключен',
        'settings.hiddenGroup': 'выключена',
        'card.hiddenInDialog': 'Скрыт в диалоге',
        'card.hiddenGroupInDialog': 'Скрыта в диалоге',
        'card.enableExpert': 'Включить эксперта в выборе роли',
        'card.disableExpert': 'Выключить эксперта в выборе роли',
        'card.enableGroup': 'Включить команду и её экспертов',
        'card.disableGroup': 'Выключить команду в выборе роли',
        'card.memoryOff': 'Память выключена',
        'card.new': 'Новый',
        'card.newHint': 'Создан после стартового каталога',
        'card.levelHint': 'Уровень растёт от заметок, самообучения, взаимодействий и времени в каталоге',
        'card.collaboration': 'Связи: {n}',
        'card.collaborationHint': 'Приглашения коллег и передачи задач; чаще всего с: {name}',
        'card.topPartner': 'Чаще с: {name}',
        'suggestions.title': 'Предложения по итогам сессий',
        'suggestions.subtitle': 'Чего не хватило в каталоге — можно создать или отклонить',
        'suggestions.expert': 'Не хватает эксперта',
        'suggestions.team': 'Не хватает команды',
        'suggestions.create': 'Создать',
        'suggestions.dismiss': 'Отклонить',
        'suggestions.createdExpert': 'Эксперт создан',
        'suggestions.createdTeam': 'Команда создана',
        'suggestions.dismissed': 'Предложение отклонено',
        'suggestions.groupTag': 'Группа',
        'suggestions.groupAction': 'добавить в состав и обновить описание',
        'suggestions.groupPreview': 'Посмотреть новое описание группы',
        'suggestions.createdExpertGroup': 'Эксперт создан, группа обновлена',
        'tab.experts': 'Эксперты',
        'tab.groups': 'Группы',
        'count.experts': '{n} эксперт|{n} эксперта|{n} экспертов',
        'count.groups': '{n} группа|{n} группы|{n} групп',
        'count.members': '{n} участник|{n} участника|{n} участников',
        'count.selected': 'Выбрано: {n}',
        'count.inGroups': 'В группах: {n}',
        'select.toggle': 'Выбрать «{name}»',
        'select.count': 'Выбрано: {n}',
        'select.enable': 'Включить выбранных',
        'select.disable': 'Отключить выбранных',
        'select.group': 'Создать группу',
        'select.clear': 'Сбросить выбор',
        'select.all': 'Выбрать в списке',
        'notice.bulkEnabled': 'Включено: {n}',
        'notice.bulkDisabled': 'Отключено: {n}',
        'action.addExpert': 'Добавить эксперта',
        'action.addGroup': 'Добавить группу',
        'action.refresh': 'Обновить',
        'action.edit': 'Изменить',
        'action.delete': 'Удалить',
        'action.save': 'Сохранить',
        'action.saving': 'Сохраняем…',
        'action.cancel': 'Отмена',
        'action.close': 'Закрыть',
        'action.improve': 'Улучшить нейросетью',
        'action.improving': 'Модель пишет…',
        'action.restore': 'Вернуть прежний текст',
        'action.retry': 'Повторить',
        'action.expand': 'Показать полностью',
        'action.collapse': 'Свернуть',
        'action.clearFilters': 'Сбросить фильтры',
        'action.showMembers': 'Состав',
        'action.hideMembers': 'Скрыть состав',
        'action.dismiss': 'Скрыть',
        'search.placeholder': 'Поиск по имени, направлению и описанию',
        'search.groupPlaceholder': 'Поиск по группам и участникам',
        'search.membersPlaceholder': 'Найти эксперта',
        'filter.all': 'Все',
        'loading': 'Загружаем каталог…',
        'empty.experts.title': 'Пока нет экспертов',
        'empty.experts.body': 'Добавьте первого специалиста: имя, направление и пара предложений о том, что он делает. Описание можно доверить нейросети.',
        'empty.groups.title': 'Пока нет групп',
        'empty.groups.body': 'Соберите первую группу: например, команду под мобильный проект или отдел поддержки 1С.',
        'empty.search.title': 'Ничего не найдено',
        'empty.search.body': 'Измените запрос или сбросьте фильтры.',
        'error.loadTitle': 'Не удалось загрузить каталог',
        'error.actionTitle': 'Не удалось выполнить действие',
        'error.connection': 'Нет связи с DSH. Проверьте, что приложение запущено, и повторите.',
        'form.newExpert': 'Новый эксперт',
        'form.editExpert': 'Редактирование эксперта',
        'form.name': 'Имя и специальность',
        'form.namePlaceholder': 'Например, Анна — Backend-разработчик (Python)',
        'form.direction': 'Направление',
        'form.directionPlaceholder': 'Например, Backend или 1С',
        'form.directionHint': 'Выберите из подсказок или введите своё.',
        'form.gender': 'Пол',
        'form.genderFemale': 'Женский',
        'form.genderMale': 'Мужской',
        'form.genderUnspecified': 'Не указан',
        'form.genderHint': 'Портреты подбираются по полу эксперта.',
        'form.genderRequired': 'Укажите пол эксперта.',
        'form.expertIcon': 'Иконка эксперта',
        'form.expertIconHint': 'Показаны только портреты, подходящие по полу.',
        'form.iconOption': 'Иконка',
        'form.description': 'Описание роли',
        'form.descriptionPlaceholder': 'Личность, правила, процесс, инструменты, критерии успеха…',
        'form.descriptionHint': 'Полный role prompt: личность, правила, процесс, инструменты и критерии.',
        'form.nameRequired': 'Укажите имя эксперта.',
        'form.directionRequired': 'Укажите направление эксперта.',
        'form.improveHint': 'Заполните имя и направление — модель напишет полный role prompt.',
        'form.improveError': 'Не удалось получить текст: {message}',
        'form.improvedBy': 'Текст подготовлен моделью {model}',
        'form.newGroup': 'Новая группа',
        'form.editGroup': 'Редактирование группы',
        'form.groupName': 'Название группы',
        'form.groupNamePlaceholder': 'Например, Команда мобильного приложения',
        'form.groupIcon': 'Иконка группы',
        'form.groupIconHint': 'Выберите групповую иконку из набора.',
        'form.groupDescription': 'Для каких задач',
        'form.groupPlaceholder': 'Что закрывает группа и когда её подключать…',
        'form.members': 'Эксперты в группе',
        'form.membersEmpty': 'В каталоге пока нет экспертов — сначала добавьте их на вкладке «Эксперты».',
        'form.groupNameRequired': 'Укажите название группы.',
        'confirm.deleteExpertTitle': 'Удалить эксперта?',
        'confirm.deleteExpertBody': '«{name}» исчезнет из каталога и из всех групп. Это действие нельзя отменить.',
        'confirm.deleteGroupTitle': 'Удалить группу?',
        'confirm.deleteGroupBody': '«{name}» исчезнет из каталога. Эксперты останутся на месте.',
        'confirm.delete': 'Удалить',
        'notice.expertSaved': 'Эксперт сохранён',
        'notice.groupEnabled': 'Команда включена; её эксперты также включены.',
        'notice.groupDisabled': 'Команда выключена; отдельные эксперты остались включёнными.',
        'notice.expertDeleted': 'Эксперт удалён',
        'notice.groupSaved': 'Группа сохранена',
        'notice.groupDeleted': 'Группа удалена',
        'expert.noDescription': 'Описание пока не заполнено.',
        'direction.unknown': 'Без направления',
        'group.noMembers': 'Состав пока не выбран',
        'group.noDescription': 'Описание группы пока не заполнено.',
        'group.andMore': 'и ещё {n}',
      },
      en: {
        'panel.label': 'Experts',
        'panel.title': 'Experts',
        'panel.subtitle': 'A catalog of specialists and teams: find an expert for the task or assemble a group.',
        'role.button': 'Experts',
        'role.menuTitle': 'Role for this conversation',
        'role.menuHint': 'The choice applies to the next message. An answer already in progress is unchanged.',
        'role.search': 'Search an expert or group',
        'role.noDirection': 'No direction',
        'role.experts': 'Experts',
        'role.groups': 'Teams',
        'role.teams': 'Teams',
        'role.noResultsTab': 'Nothing in this tab',
        'role.clear': 'No role',
        'role.clearHint': 'Ordinary assistant',
        'role.empty': 'All roles are disabled',
        'role.emptyHint': 'Enable roles in Settings → Experts → Expert roles.',
        'role.noResults': 'Nothing found',
        'role.selectedAria': 'Selected role: {name}. Press to change.',
        'role.openAria': 'Choose an expert or group for this conversation',
        'role.loading': 'Loading roles…',
        'tool.working': 'Reporting the executor…',
        'tool.works': 'working',
        'tool.here': 'in this conversation',
        'tool.hereMale': 'personally, in this conversation',
        'tool.hereFemale': 'personally, in this conversation',
        'tool.subagent': 'subagent',
        'tool.team': 'team',
        'tool.finished': 'work finished',
        'tool.finishedMale': 'finished the piece',
        'tool.finishedFemale': 'finished the piece',
        'tool.inProgress': 'in progress',
        'tool.result': 'work result',
        'tool.notStarted': 'failed to start',
        'tool.task': 'task',
        'tool.checkpoint': 'intermediate result',
        'tool.assignedBy': 'assigner: {from}',
        'tool.returned': 'task returned with status — {status}',
        'tool.lead': 'the lead',
        'tool.statusDone': 'done',
        'tool.statusAborted': 'aborted',
        'tool.statusError': 'error',
        'tool.statusTokens': 'token limit',
        'tool.statusRefusal': 'refusal',
        'toast.region': 'Executor notifications',
        'toast.checkpoint': 'Intermediate result',
        'toast.close': 'Dismiss notification',
        'role.error': 'Could not load roles: {message}',
        'role.members': 'Members: {n}',
        'settings.label': 'Experts',
        'settings.title': 'Expert roles',
        'settings.subtitle': 'Enable or disable experts and groups for the role button in the conversation window. Disabled roles stay in the catalog and in their groups. The global memory switch below turns memory and self-learning on or off for all experts and teams at once.',
        'settings.openCatalog': 'Open catalog',
        'settings.experts': 'Experts',
        'settings.groups': 'Groups',
        'settings.search': 'Search the catalog',
        'settings.enabledOf': 'Enabled: {enabled} of {total}',
        'settings.toggleAria': 'Offer “{name}” in the conversation window',
        'settings.memoryGlobal': 'Expert memory across sessions',
        'settings.memoryGlobalHint': 'One switch for the whole plugin: on — every expert and team remembers and self-learns after a turn; off — nobody does. Existing notes are kept.',
        'settings.memoryGlobalAria': 'Keep expert memory and self-learning across sessions',
        'settings.empty': 'No entries yet',
        'settings.loading': 'Loading the catalog…',
        'settings.error': 'Could not save the setting: {message}',
        'settings.hidden': 'off',
        'settings.hiddenGroup': 'off',
        'card.hiddenInDialog': 'Hidden in the composer',
        'card.hiddenGroupInDialog': 'Hidden in the composer',
        'card.enableExpert': 'Enable the expert in the role picker',
        'card.disableExpert': 'Disable the expert in the role picker',
        'card.enableGroup': 'Enable the team and its experts',
        'card.disableGroup': 'Disable the team in the role picker',
        'card.memoryOff': 'Memory is off',
        'card.new': 'New',
        'card.newHint': 'Created after the initial catalog',
        'card.levelHint': 'The level grows with notes, self-learning, collaboration and time in the catalog',
        'card.collaboration': 'Links: {n}',
        'card.collaborationHint': 'Invitations and handoffs; most often with: {name}',
        'card.topPartner': 'Most often with: {name}',
        'suggestions.title': 'Proposals from finished sessions',
        'suggestions.subtitle': 'What the catalog lacked — create or dismiss',
        'suggestions.expert': 'Missing expert',
        'suggestions.team': 'Missing team',
        'suggestions.create': 'Create',
        'suggestions.dismiss': 'Dismiss',
        'suggestions.createdExpert': 'Expert created',
        'suggestions.createdTeam': 'Team created',
        'suggestions.dismissed': 'Proposal dismissed',
        'suggestions.groupTag': 'Group',
        'suggestions.groupAction': 'add to the roster and update the description',
        'suggestions.groupPreview': 'Preview the updated group description',
        'suggestions.createdExpertGroup': 'Expert created, group updated',
        'tab.experts': 'Experts',
        'tab.groups': 'Groups',
        'count.experts': '{n} expert|{n} experts',
        'count.groups': '{n} group|{n} groups',
        'count.members': '{n} member|{n} members',
        'count.selected': 'Selected: {n}',
        'count.inGroups': 'In groups: {n}',
        'select.toggle': 'Select “{name}”',
        'select.count': 'Selected: {n}',
        'select.enable': 'Enable selected',
        'select.disable': 'Disable selected',
        'select.group': 'Create group',
        'select.clear': 'Clear selection',
        'select.all': 'Select in list',
        'notice.bulkEnabled': 'Enabled: {n}',
        'notice.bulkDisabled': 'Disabled: {n}',
        'action.addExpert': 'Add expert',
        'action.addGroup': 'Add group',
        'action.refresh': 'Refresh',
        'action.edit': 'Edit',
        'action.delete': 'Delete',
        'action.save': 'Save',
        'action.saving': 'Saving…',
        'action.cancel': 'Cancel',
        'action.close': 'Close',
        'action.improve': 'Improve with AI',
        'action.improving': 'Model is writing…',
        'action.restore': 'Restore previous text',
        'action.retry': 'Retry',
        'action.expand': 'Show full text',
        'action.collapse': 'Collapse',
        'action.clearFilters': 'Clear filters',
        'action.showMembers': 'Members',
        'action.hideMembers': 'Hide members',
        'action.dismiss': 'Dismiss',
        'search.placeholder': 'Search names, directions and descriptions',
        'search.groupPlaceholder': 'Search groups and members',
        'search.membersPlaceholder': 'Find an expert',
        'filter.all': 'All',
        'loading': 'Loading the catalog…',
        'empty.experts.title': 'No experts yet',
        'empty.experts.body': 'Add the first specialist: a name, a direction and a couple of sentences about their work. The AI can write the description.',
        'empty.groups.title': 'No groups yet',
        'empty.groups.body': 'Assemble the first group: a mobile project team or a 1C support desk, for example.',
        'empty.search.title': 'Nothing found',
        'empty.search.body': 'Change the query or clear the filters.',
        'error.loadTitle': 'Could not load the catalog',
        'error.actionTitle': 'Could not complete the action',
        'error.connection': 'No connection to DSH. Check that the application is running and retry.',
        'form.newExpert': 'New expert',
        'form.editExpert': 'Edit expert',
        'form.name': 'Name and specialty',
        'form.namePlaceholder': 'For example, Anna — Backend Developer (Python)',
        'form.direction': 'Direction',
        'form.directionPlaceholder': 'For example, Backend or 1C',
        'form.directionHint': 'Pick a suggestion or type your own.',
        'form.gender': 'Gender',
        'form.genderFemale': 'Female',
        'form.genderMale': 'Male',
        'form.genderUnspecified': 'Not specified',
        'form.genderHint': 'Portraits are filtered by the expert gender.',
        'form.genderRequired': 'Choose the expert gender.',
        'form.expertIcon': 'Expert icon',
        'form.expertIconHint': 'Only portraits matching the gender are shown.',
        'form.iconOption': 'Icon',
        'form.description': 'Role brief',
        'form.descriptionPlaceholder': 'Identity, rules, process, tools, success criteria…',
        'form.descriptionHint': 'A full role prompt: identity, rules, process, tools and criteria.',
        'form.nameRequired': 'Enter the expert name.',
        'form.directionRequired': 'Enter the expert direction.',
        'form.improveHint': 'Fill in the name and direction — the model will write a full role prompt.',
        'form.improveError': 'Could not get the text: {message}',
        'form.improvedBy': 'Text prepared by {model}',
        'form.newGroup': 'New group',
        'form.editGroup': 'Edit group',
        'form.groupName': 'Group name',
        'form.groupNamePlaceholder': 'For example, Mobile app team',
        'form.groupIcon': 'Group icon',
        'form.groupIconHint': 'Pick a group icon from the set.',
        'form.groupDescription': 'What the group is for',
        'form.groupPlaceholder': 'What the group covers and when to bring it in…',
        'form.members': 'Experts in the group',
        'form.membersEmpty': 'The catalog has no experts yet — add them on the Experts tab first.',
        'form.groupNameRequired': 'Enter the group name.',
        'confirm.deleteExpertTitle': 'Delete this expert?',
        'confirm.deleteExpertBody': '“{name}” will disappear from the catalog and from every group. This cannot be undone.',
        'confirm.deleteGroupTitle': 'Delete this group?',
        'confirm.deleteGroupBody': '“{name}” will disappear from the catalog. Its experts stay.',
        'confirm.delete': 'Delete',
        'notice.expertSaved': 'Expert saved',
        'notice.groupEnabled': 'Team enabled; its experts were enabled too.',
        'notice.groupDisabled': 'Team disabled; individual experts stay enabled.',
        'notice.expertDeleted': 'Expert deleted',
        'notice.groupSaved': 'Group saved',
        'notice.groupDeleted': 'Group deleted',
        'expert.noDescription': 'No description yet.',
        'direction.unknown': 'No direction',
        'group.noMembers': 'No members yet',
        'group.noDescription': 'No group description yet.',
        'group.andMore': 'and {n} more',
      },
    }

    /**
     * Bind the page copy. The Client locale service is used when it is mounted;
     * the browser language (Russian-first for this plugin) is the fallback.
     * @param {any} ctx client Cordis context.
     * @returns {(key: string, vars?: Record<string, string | number>) => string}
     */
    function bindCopy(ctx) {
      const localeId = /^ru\b/iu.test(typeof navigator === 'undefined' ? '' : navigator.language ?? '') ? 'ru' : 'en'
      const fallback = COPY[localeId] ?? COPY.ru
      /** @param {string} key @param {Record<string, string | number>} [vars] */
      const local = (key, vars) => {
        const template = fallback[key] ?? COPY.ru[key] ?? key
        if (vars === undefined) return template
        return template.replace(/\{(\w+)\}/gu, (match, name) => (name in vars ? String(vars[name]) : match))
      }
      const locale = ctx.get('locale')
      if (locale === undefined || locale === null) return local
      try {
        for (const [id, dict] of Object.entries(COPY)) locale.register(NS, id, dict)
        const bound = locale.bind(NS)
        /** @param {string} key @param {Record<string, string | number>} [vars] */
        return (key, vars) => {
          try {
            let template = bound(key)
            if (typeof template !== 'string' || template === key) template = fallback[key] ?? COPY.ru[key] ?? key
            if (vars === undefined) return template
            return template.replace(/\{(\w+)\}/gu, (match, name) => (name in vars ? String(vars[name]) : match))
          } catch {
            return local(key, vars)
          }
        }
      } catch (error) {
        console.warn('[dsh_experts_plgn] locale registration failed:', error)
        return local
      }
    }

    /**
     * Russian plural form for a count template with `one|few|many`.
     * @param {number} count
     * @param {string} template
     * @returns {string}
     */
    function countLabel(count, template) {
      const forms = template.split('|')
      const mod10 = count % 10
      const mod100 = count % 100
      let form = forms[forms.length - 1]
      if (forms.length === 3) {
        if (mod10 === 1 && mod100 !== 11) form = forms[0]
        else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) form = forms[1]
      } else if (count === 1) {
        form = forms[0]
      }
      return form.replace('{n}', String(count))
    }

    /** @param {string} name @returns {string} */
    function initials(name) {
      const words = name.trim().split(/\s+/u).filter(Boolean)
      if (words.length === 0) return '?'
      if (words.length === 1) return words[0].slice(0, 1).toLocaleUpperCase('ru')
      return `${words[0].slice(0, 1)}${words[1].slice(0, 1)}`.toLocaleUpperCase('ru')
    }

    /** @param {string} name @returns {string} compact personal name for member summaries. */
    function shortName(name) {
      const [person, specialty] = String(name).split(' — ')
      if (specialty !== undefined) return person.trim()
      return name.trim().split(/\s+/u).slice(0, 2).join(' ')
    }

    /** @param {string} name @returns {string} роль участника без личного имени. */
    function roleOf(name) {
      const [, specialty] = String(name).split(' — ')
      return (specialty ?? name).trim()
    }

    /** Stable tone bucket per direction, so a card keeps its colour. */
    function toneOf(direction) {
      const value = String(direction ?? '')
      let hash = 0
      for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0
      return ['business', 'success', 'warn', 'error', 'idle'][hash % 5]
    }

    /** @param {string} query @param {string} [haystack] */
    function matches(query, ...haystack) {
      const needle = query.trim().toLocaleLowerCase('ru')
      if (needle === '') return true
      return haystack.some((value) => String(value ?? '').toLocaleLowerCase('ru').includes(needle))
    }

    /** Short filter group titles (at most two words) for catalog directions. */
    const DIRECTION_GROUPS = new Map([
      ['контент и креатив', 'Контент'],
      ['техническая инженерия', 'Разработка'],
      ['данные и ai', 'Данные+AI'],
      ['данные', 'Данные+AI'],
      ['маркетинг и рост', 'Маркетинг'],
      ['продуктовый дизайн', 'Дизайн UX'],
      ['игры и пространственные вычисления', 'Игры'],
      ['разработка игр', 'Игры'],
      ['проекты и качество', 'Проекты'],
      ['безопасность и комплаенс', 'Безопасность'],
      ['безопасность', 'Безопасность'],
      ['операции и hr', 'Операции'],
      ['глобальная разработка', 'Зарубежные рынки'],
      ['архитектура', 'Архитектура'],
      ['управление', 'Управление'],
      ['1с', '1С'],
      ['дизайн', 'Дизайн UX'],
      ['qa / тестирование', 'QA'],
      ['аналитика', 'Аналитика'],
      ['backend', 'Разработка'],
      ['fullstack', 'Разработка'],
      ['frontend', 'Разработка'],
      ['devops / инфраструктура', 'Разработка'],
      ['документация', 'Документация'],
      ['мобильная разработка', 'Разработка'],
      ['игровой аудиодизайн, процедурный синтез и интеграция звука', 'Звук'],
      ['гейм-дизайн, системные механики, баланс и взаимодействия', 'Игры'],
      ['автоматизированная проверка визуальных контрактов, пиксельн…', 'QA'],
      ['godot: визуальные эффекты, частицы, шейдеры, проверка кадро…', 'Игры'],
      ['qa игровых сборок и релизная приемка', 'QA'],
    ])

    /** Direction label for display: a short group title of at most two words. */
    function directionLabel(value) {
      const raw = String(value ?? '').trim()
      if (raw === '') return ''
      const key = raw.toLocaleLowerCase('ru').replace(/ё/gu, 'е')
      const known = DIRECTION_GROUPS.get(key)
      if (known !== undefined) return known
      const head = raw.split(/[,:;—–]/u)[0].replace(/…$/u, '').replace(/\/.*$/u, '').trim()
      const words = head.split(/\s+/u).filter((word) => word !== '' && !/^(и|или|для|в|на|по|с|под|из|к|о|об|от|до)$/iu.test(word))
      const short = (words.length > 0 ? words : head.split(/\s+/u).filter(Boolean)).slice(0, 2).join(' ')
      return short === '' ? '' : short.charAt(0).toLocaleUpperCase('ru') + short.slice(1)
    }

    /** Case-insensitive grouping key for a direction. */
    function directionKey(value) {
      return directionLabel(value).toLocaleLowerCase('ru')
    }

    /**
     * Strip Markdown decoration for a card preview. The stored role brief keeps
     * its Markdown (it becomes the system prompt); expanding the card shows the
     * original text again.
     * @param {unknown} value
     * @returns {string}
     */
    function plainPreview(value) {
      return String(value ?? '')
        .replace(/~~~[\s\S]*?~~~/gu, ' ')
        .replace(/^#{1,6}\s+/gmu, '')
        .replace(/\*\*([^*]+)\*\*/gu, '$1')
        .replace(/__([^_]+)__/gu, '$1')
        .replace(/`([^`]+)`/gu, '$1')
        .replace(/^\s*[-*]\s+/gmu, '• ')
        .replace(/\n{3,}/gu, '\n\n')
        .trim()
    }

    /**
     * Первое предложение описания группы — её краткое описание мелким шрифтом.
     * Длинный role prompt остаётся раскрываемым текстом ниже.
     * @param {unknown} value
     * @returns {string}
     */
    function shortDescription(value) {
      const flat = plainPreview(value)
      if (flat === '') return ''
      const match = flat.match(/^[\s\S]{0,200}?[.!?](?:\s|$)/u)
      const sentence = (match === null ? flat : match[0]).trim()
      const clean = sentence.replace(/^Ты\s*—\s*/u, '').replace(/^./u, (letter) => letter.toLocaleUpperCase('ru'))
      if (clean.length <= 160) return clean
      return `${clean.slice(0, 159).trimEnd()}…`
    }

    // ---- role icon set ------------------------------------------------------

    const EXPERT_ICON_COUNT = 36
    const GROUP_ICON_COUNT = 48
    const EXPERT_ICON_IDS = Array.from({ length: EXPERT_ICON_COUNT }, (_, index) => `face-${index + 1}`)
    const GROUP_ICON_IDS = Array.from({ length: GROUP_ICON_COUNT }, (_, index) => `group-${index + 1}`)
    const FEMALE_FACE_IDS = ['face-2', 'face-3', 'face-6', 'face-14', 'face-16', 'face-17', 'face-20', 'face-21', 'face-22', 'face-24', 'face-27', 'face-30', 'face-33']
    const MALE_FACE_IDS = ['face-1', 'face-4', 'face-5', 'face-7', 'face-8', 'face-9', 'face-10', 'face-12', 'face-13', 'face-15', 'face-18', 'face-19', 'face-23', 'face-25', 'face-26', 'face-28', 'face-31', 'face-32', 'face-35']
    const faceIdsForGender = (gender) => gender === 'female' ? FEMALE_FACE_IDS : gender === 'male' ? MALE_FACE_IDS : EXPERT_ICON_IDS
    const ICON_DATA = {"face-1":"data:image/webp;base64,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","face-2":"data:image/webp;base64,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","face-3":"data:image/webp;base64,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","face-4":"data:image/webp;base64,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","face-5":"data:image/webp;base64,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","face-6":"data:image/webp;base64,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","face-7":"data:image/webp;base64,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","face-8":"data:image/webp;base64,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","face-9":"data:image/webp;base64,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","face-10":"data:image/webp;base64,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","face-11":"data:image/webp;base64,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","face-12":"data:image/webp;base64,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","face-13":"data:image/webp;base64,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","face-14":"data:image/webp;base64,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","face-15":"data:image/webp;base64,UklGRhwKAABXRUJQVlA4WAoAAAAQAAAAXwAAXwAAQUxQSKYAAAABgCTAbdxm/v9p3BISALO1h4iYAN5oPd5G0y20myfHKLnGyDlC7nZK9FKmk1JtlOyhbAel7yl/Sw131HFDLefU8yo1nVHXCbW9R32vUeNb1PkStX4f1PtdUPPvgLr/C0I1vgMU412gFu8DpbiEStxCIa6hDvdQhtEqDBfhKmqwWILVCiwXYD0OwzAso3CNwTgE6wjc7Ui0ItWGZAvilyg5RtkneB0BVlA4IFAJAAAQKQCdASpgAGAAPj0aiUOiIYrlO3gQAeJQBjHAwp76S+lTXf7d5AO2yM92M/yP6P1T/MK56fmT6Kn6+ewB0t/ocftH6ovrD+UBjgHkh/fPq39ffHv5z9wOZUyn/M+ZvffwAvWn+e3wMAH1y777Ua77/6r0UP9dx13mnsB/yb+1/+H/Dewx9Qefr6Y/9X+g+Aj9autT6GDmHyZQP/3bQuiuF9E8TG0X5ufAUP3MC7b5IlAiy2nOjH15tdKrFLropjDYWGrwuxAVVLNuCbbcAxRM09kgh77cZUzsA7WK4vlQ2y8o8dus9wdQx+1G8LjvAUUZJ4JQw17qG5oIyxWStKpr0xXXcy5RV6+/s4Jq0I52/ACHKXvqiXQlOC00qnRnzKhx5k0tuiQleDgr/seETb2e56CFCdYRLDmBu2HhOrAkaAAMnSxzuDtDX1R9V06Xz/AAAP7/YBmf/+DfEf/16jX1EFBjS29/0f2wy7IoEa3FlWz5esypL3n+E/BGgEyaWa7btFeIL7PrCAfv9v/HDz++q8HGKxK/Z93B1s14E8GixEP8XlVUzk1JH2vnupRTamZmLeLd7cC5q2wT0BnHKdl/cV/gLb6fAvaG93RZHTaYBr6DAbvPnTavbK+iKAiCqCymdtvGqM+E//4xdKP4riH9/aeVuZuUhCAUTPNxY7OX3BEbqLISIdYtq0FiJgl5IAn5td//XqgzrOxAw/v1sDqzGwOIQr//A1j+j4nWLYDB1mZuD0yfkmRpycO3u0IS9ZpSOHTPmA+tqzwve8hUarrdWycZeN9oVcOaqxjU47ET+s/E8czTu2YVSXeL6+xkbY9YmIFpLwv8s7k4qt7FUQNgrfP6i6+2AS5WMZ8oO+tj7L0tB2z/MGedt7cWD+8hD2/ipRUHJOqUxVJIO4YyfM3p0tZhEdh0niWERLh1mkqOvZnNevCTKVZlECRH9eftdAUzSelu8X/DjYYusJndjiYLvTf5FY3s9L1rrNGN2X6ZPhVPX3cl6TVF/gJ49a7qPt7gcKZXesPVMCrMqrosoyvLgTQX6l5AnLS79aQao5TF7M7r7D9iswKaBAWaBmvHyqgkBePXZWzB8croqZU4Ln2BpHydDKYd+vwghxCua6N6YAxhQees0rpsnF+CqAU3R//wI7v8qWpkEg/GAHXjmaS6R+VXpvq8Z3ABkoeL2WNEf6mtU2PRgm92W9Mi2LqGIHavwmX+K4Xki20VH94FWQJrMSbiHvRhinfkWiHarIicV/JSEDlDh6uuHI0oisCdGHo5EBlT1Y78c3CNdrb84slaifV35/QT1tkIqWMFQACxvnhFjTv48nWPKD5V2uzM95Ox3X0lJ4sfJ8FXAR4XB1QS9+u7TwSZy251PJR53ayG2/xc10m8xNyRpsB+frNdlbRRIfWBXShXpjlKSDxKhjz15mG9s4vbYIEZyZ4TNtw6lNcO7dYiWuEmWjwKfGMDDiWeOaH6A0lLRBbve6iuJtTRYS8LiLLzymBKpzoOa69PhiRGWM3npiPaSpwr0bG+RaSX3wYxtQMD3fnOdWJtXX4n5feGOz/5EefZCCflT0+RLs3yVGocs3gMc2RP8T5YJbN+KZ6KNA0Hao+21kgdOlVu96Y3q/0OP9+gcKL8nsdKA5JTbyID3jjlnOJvaqK67WU4CBempzIdyog8WqDxF4/J7fszwVfFDsyeUB78Q9YYYTJNoAqUs979aoti9g9cqsHn3zerZfmaprgTDtVZedogmunYtekEGAGcbMui0Ovn2Qo0V9JgyExE6jL20O1dP5IYv3UPNlaot9YrXjE2T8w9Tr23EbNMt2sFnbAlCdfs5qZx/5uxPB0iKHNUmVgC4NH5Kex2aqnRFU4vqzciQitMAsBTZuqh3yLCTcf9z6IMaAn4e9nSHhEO9So6zbYc3c3BXjiZwg/Y/EUbFS2KcyoF3J3OHliMtQvjHGnNi9c3qq/Geknko+PG0ab/pw1ojv9PpBwDoDmLgriLnha621/xqAvozolD3ouimh5lCNZxKJCvTnrSaKGNElSuol5HnpWU+Vrb7yUVG/YuJkkKDdn13hNipJat7t8738fyzp17D75X8mNnZZwKK/RK/SpTP7Iy+DwdtEDvNu8hTmWHdZsNjJYV3ZYLfDlONRwmFqANtsqWK1E/R8RBR3N7GRZjfjyRzrHXAdS6XXUqksoQnh3gbxb4MacWXqyjp349MlfuUjEO9HxwE/0hPtlXm1mw1FVtp+VjJC70geSWPvc7y2ubqAIbw5Z8EbS784uwAhih/GSUlLBNXvdChu27WAejj8BH8m0zhtxz5UZHZcz7Lb+SIKsrYFzEgmdU6Ex2WRG8Hz6Z79/wP62qiOuYvMFJqeyZ1GU865kodenu9uXi1Tszs14WQjKHiEgEA/WjQY2jpGwJyCoEKME+dqx6+V5rm5tIDQ/98jRaMTtzxKz7ues45B49TEgZsQvJZT20piy+mUyyQPWryDeEpWZ2+U8mkB6db78vQA7fxuzRYgcQpcW16xoO2lYyldSFxfVVUPvkKOoJzGpdR192qfDtqZktoyqhcYt1DnWj2SxkUi2Z2S6054+IB+Ph5eKIMaT+/lP+P+jJ2OaRqBzj9xxyrq4B5sWCURFdS69yqxfJggAwPSd441COh+Gcnj0dTFRRRXZkzzrOsT/LrV+OaWzesf/1Um6Pw7+cA9Gvhm88H+4I5EF3kupINiG/3I0FkBm9MWSqXBE3qpXPIhOeWIUyIxR33UzVJaW/OVzlA+e8aAiz3XTrlVbe5br6SnI0tthPErSCvRzAcF5XH0WW3KAWyKe3Wfbmn2fQDcz1dQTbtxqIXb+1L4I2tUe/NFBr5s/Sk7aYHJ/EHqSK+2sNNtbE8xpejTUrEpGbNZetHnwcj8afkLvT94FAZc0FldoDhAqg3h/mMUtSpFzMiKqzL+Tt88SGuNgBlsYj06Pk4hJVx4fkg2YswvjfKgsdu+vaW3pkZV6AvXBpCwobJIt63KPl9oQzN7tJXomN65oHLstFLaUxn6HG+yfzmj2YEsH6QDzuTM8Ob/n96YAPayVAfQOhQZddzy078qpYJtEPKEl9QGaV7e3wTkEvYmw6rxAMFvusBeJ7w3xNqNH3jOYrTP1ClyL90TBjFR36/LO0UESzEnX5ym4yQQ/+kOQyaH3/gAAAAAAAAA==","face-16":"data:image/webp;base64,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","face-17":"data:image/webp;base64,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","face-18":"data:image/webp;base64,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","face-19":"data:image/webp;base64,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","face-20":"data:image/webp;base64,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","face-21":"data:image/webp;base64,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","face-22":"data:image/webp;base64,UklGRkIKAABXRUJQVlA4WAoAAAAQAAAAXwAAXwAAQUxQSKYAAAABgCTAbdxm/v9p3BISALO1h4iYAN5oPd5G0y20myfHKLnGyDlC7nZK9FKmk1JtlOyhbAel7yl/Sw131HFDLefU8yo1nVHXCbW9R32vUeNb1PkStX4f1PtdUPPvgLr/C0I1vgMU412gFu8DpbiEStxCIa6hDvdQhtEqDBfhKmqwWILVCiwXYD0OwzAso3CNwTgE6wjc7Ui0ItWGZAvilyg5RtkneB0BVlA4IHYJAADwLACdASpgAGAAPj0aikMiIaEUC49AIAPEtQBheAKkW9j816u/1v70/kzzbpoez3+Z9yvwO9VXmEfq90yPMB+3H66e676VfQN/rX+d64j0UemQ/b79qsMv+iXym/sX5Fftz28XsRJD94/0PETwAvx7+ef6HfAwAfnf9W/3P2wemtqm3of+v5AKgH+i/+t7MP9R/6v895/fzz/Lf+X3Cv5b/Zf+Z/evax9mPpF/tA6qMmgUH/Yq72yxjCw1nkq7gZ5e52ppuEU9wDjRqx54oLVEWT+h2rxHFsNJ1SIlE/5pmpZtxt+51vrWd0FQc10HMGa7peOGt0UckkJVkNC7yY9HtSyAsMx9tIgTFEX60KbMJOeAsPWrlX6SiA0cXmf5MuWAD9P31UL+IJYNfWiQG/KcZibjTX++a24TVcRAC1fM5pmlWff+MmMZVtfrVyLFZGZlM7Ed8/lkjZvwBNZDiBxMoPLHa5t0Xy1PG+RAP8y7AAD+/2AY0d/mtz/eZvGMbkAA2//ab4y6Tc1mC8exKTLt9rOS6RP0FJquV9RPyIJn5C2iZV/R15R9RsvUMBqSDcEFrc0+dsmwgUT75DYgbcDaYwr8xiN1G3zuq1jj23F4EzSJZtPMLbbah/vsKLSnT24mstJkZH3I3rKqWGo0N3JD4/+9UTPzUCufvftV86T75iQQF18V7MPS5tH91L/yr4UdofO0QDuvzrLw7oSrVqJL25Vxe4COi/trJkPbFpIXSP+vMY1d3sOQtW6U+W41BBjO/ZUgBOqle2ZM4t+2Y6/L4dWCXxS/7o0MmMkdDYT3CqWRvCMg0u+/zJidxCaV4/NxFQS69zV/vmF9NLwCPRDe1Jaa8BMf29aUUuRLFJc5jKYIou+J+D/tOCNc/XQflomLjoi+09rcqG5NnjrDjwsq5+BLC+/q7yAY5jDjeGumiVORhNjhYLlbIBF0NxtCx+0t12ad//sr2v82jom4Vpb8pj63bxv3OnLS7oh9FGaKmZb8EhGa+EX67MkqP2hvb/udHASQk+QejcR7IErQqGjwEtTfverN80Aj9NPSau+7+W/CaYsyIbNQkRf5JtOODRgUWc3PRwguLrvsu8Awh+17QFw+kYlnF6HRbN24A0xM4mQ/xV1niTG0Lra7oqa6zXEPhaKXOCKuIcOuNOPUcKBxYXf/E9DoD8S525xcQO/LTheomG3It8d+1cKw4JDOsfvgAIen1nCV1ThgEMeNZq8tm0oxSz01ttlUH/Yx8Flm3wDdkQWiF3JDnTQmVd4cCP8hN69ecsBpFUYkKfNWcf/qPPjFXKPeUJNcHO+RwNj2DoduY1zbYb8RPWbbmsxg/XkGGPT0a4fSPpjR5vQpxnn8JrKarRyqikfmL28UVXXQXIJbnI9/jgkeX71up3Untd/Mtdipay8wXnhR4/8qqvCjgbGXZeetzxTqnlMHBvxWi9Eocd8r5q8F+E+LYAtaBiQKa/69k49Hn2nkW7FW4bmjVM81Lp9T2f70fgQp9SBiNHA7dK/bWuX0QT0m/2oGzojSQ1l9dr9UOIyCnObsS/xCTu6QgiAYcM6qOQm+sBvbCdPPgPxoNeGMBskuFk03i82vZf9KjMeMAP2Gpny6Lu+425S/RX5ewlpf6CbWpDORVZi/Pa9v0I7F9iT1jVDxvpg9vDopyatgpb85G3cw2/el3HWG6kSgsVyWVFe94VJfi1/EtWE+HeEFC+u2JpVgoLsQ7ukdSFiwjn5g9d4pOsuGwEP8DPQFq3VzDXw+M4du6ewlsbFHQ0/CJCF4gvdWine//JQqBa6FMIlkTP0kpp1dM45EUqS0jlV1JzcV81u8Q4jGpmIPBN/cX46lhRQ7jXpctLSqopv8ayWGrU+zD/4qV7QpS5Y0gbnTNkG9RaFeO0m4OZM1V8lNK/wrk1Tnr+yBPCSb2vskjJd/DVzi3hc/8io/m9bnYh44867CRKaaJ7LO9L23yKAGridATDMT0PDRBrU/BdpsQ1Hq4lyxgpBxlOKVF1jPSZEmYjeAVuXWrGJZOpvE7BabUgz7WoqSdmyZu8hqsj09uf7TF+F1OPTno1jB4N4Ov5bTaQ16AQQzmJzL50Ux1Rtl0/u4e9DOc1XYjosuDi7/n2bOcQHzBp3DD2PIxX20KV4Cr2pnYP/g+vCkFu8AJYMPy4YyHTvPyoLpcPY1Ybl/wMYG71zZ/1nv/KzaW2iwRHDnr6+dgqYQUj3Fy2ZAOOM7ofd9U/xnV35CHq+f9HKBUv5i8jVyQmsRC5q1j5vEQgQ6E2rzHD5iH0klsg2/gaNKC/uJ6xkOj8W1hRRwgwPJNJYLk/JecGqEOaaoMpKEIy88XVZ/90aQH9r04uJ6ujPRJRPjnb5yjkPqemfOJBWJ7lQerIMOpZjekDiF5dmhtYpHR+HeFsHGNgaaYZK1fG7aG6U1oatkAhj2c+eLMU+WGD0kd43hpE2WPrrAO/dHfiZP4XmJUqmfKVkyX5f3/V1oUOz4r8F2g25T+8hWZWq2BhhHC7LX7vi/HjTLK0dYnzL+cLGm/1gYB6f0fCKsm/rNJvN+AxdlTOltHPNxib2csdlvsG92+vgNe+DJjKf2f8L/4N1C0QSAFMxWgYuxRSBnVr9F7yTD7hRcNfVXV8yJStR5LhgKyVFHYnyivypEiaU5yqfb3ya5MgBqcLnmURkuQFQX2ALjnl+MuTQ2Y45+xh9/m2y3UFyC8NwxTiPTSHJ4Zp6ROkRp/w7RCKJMkJ1hhMycRHx8PIjeDQN8rvgOjf7/C/XmLvXBfelyaTvNLwnA+UmoGwY4to0TcfR+cUpBQGeMXWV6wmPZLXIf9ZQIHe36gLWyNCThkc2qXEOgXC6OSLQHl5MoTSW//lkLSgRcP5B004vNHQPQX/4opcwBnMe7rfW0g1XzU7OEoNrc0BmDoa3SZcdSufvdzFNcYV120CbBIY/lKaVEXN8zX0i6tpMJIelmyKBS0YKqM9QgdpdwBYZmxrWJx4CZXU5OKhVszL/zzxO+kVKIDghG8DzN4SIHdUr44yCbSH/p5qcxiNojKr4+a7RXRnRaRrV38lsVGSxvD0FJEXVOFlUrc5KHJXufjKKgn5pzaIlMXb0y4FoXi6nceas4+WNhRBoB1nWlkS9/vcVkvSLnF94N+hs/G0Th7x9aXrjMZML0Nczvg5PeoF4hVWBqB05DPj9EOSwcUSXt9Ky+ZdopICocq15ll3Kw73UJLKctWJAAAAAA","face-23":"data:image/webp;base64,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","face-24":"data:image/webp;base64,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","face-25":"data:image/webp;base64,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","face-26":"data:image/webp;base64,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","face-27":"data:image/webp;base64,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","face-28":"data:image/webp;base64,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","face-29":"data:image/webp;base64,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","face-30":"data:image/webp;base64,UklGRqAIAABXRUJQVlA4WAoAAAAQAAAAXwAAXwAAQUxQSKYAAAABgCTAbdxm/v9p3BISALO1h4iYAN5oPd5G0y20myfHKLnGyDlC7nZK9FKmk1JtlOyhbAel7yl/Sw131HFDLefU8yo1nVHXCbW9R32vUeNb1PkStX4f1PtdUPPvgLr/C0I1vgMU412gFu8DpbiEStxCIa6hDvdQhtEqDBfhKmqwWILVCiwXYD0OwzAso3CNwTgE6wjc7Ui0ItWGZAvilyg5RtkneB0BVlA4INQHAADwJgCdASpgAGAAPj0ai0QiIaEU6XYUIAPEtQBiSfkhu9i/ID8nfmasP9V/AXRhmS6+/0P3T/Ab1XeYB+l3+u/qf4q90fzCftH6rX+u9d3oEf0L/FdcH6EH7JemP+wvws/tv+1Xsof//NXPoA8s/8ZyzvtblNnznDPvE/6DvdGSeIj686xhQA/OX6wewrn/enP2M+Az+Yf2H/hdir0hv2ja+3yn0YNgYWZEyWoDsph9c4pfV69G61fzj0TlvaKsjp+iRSaFyKZGqOtrnHbXL7qLqBPP/TiebWo5yDn+LKHZ/O/c6mjEz9kZZCFpreyM02rTfZGvq1qz7KU/FBZCPObapS5uKyqbuRn6xQanGxJ2ivhq88FGGHK1Wc60rIDePfM6qghb8g19Z50kYSlKqKJi7u5NGrEbn30j7iBAsTiQAAD+/w1mP9/JeRPmvUns6XVeSgKEwPrrsz3758TwlddPhTWwJzLc3Qs+vr6Ow3nPFW+mi/Qd1GK9eCOT4/6710e2BeRAIN2/pd9VcBKjFxlD4KcJD0/xp4vjq6HEY+VNfgXwtJHJzqv/f4JYHK3v4zKrO9P56kwqBF5+OwHkWulAqtpnxTkww1Rwh4EiTVIt64bKCefZwubXITbB/q95QzvQh/EjeAsRfXOqiSruFBRice7/QU1/2MRYpAgKdV6Fe7wMG5jrtayRPT3gWCMdbSJ59sZeAG4NDoq4/cV7Wd5yQPY1iEWSCQuHqSm/wPktflTw4Mt2Z7nVAl0ghK0RrnMOnlMOFv0q9Ol8k38Z8kGM3OS2f7Ev3fB5oNGZVpOWkhWmvPkzrAXsQ72VD2HSRkDCivzjIBt1dPU/wQVJ3A7H3ylNr2/9fxR7AJ1U8v5e+ymvnFweFZRuuYDspgQLMQ6bqeGbWYU1lYu/76sBY/cnqCFOY+1ewplMYDQHygoaYM6CLmuOG8ujdyjBQx/n2AuQ4aRek+9MDsgByXftzaxXD3LSG8pvCigxqNnjkDoLUHZtEv2+d9HHf4coBJfLrBku50LDYFQ/D9VKTa5SW/jdLlV0NAMO+lZk30hIB0tk6WFp7d9ez/t8xGeAKeZ6Qu6soVDgGEs0+7Y43NFGcCkEBV3lLLFS4ApfEorWBJnIt5pOj9nqAFtBhi2nQhYvx0ngeqHL28yCqA+T834ivlWnA74Kq84h3nIWuFE5ymjq4ytnKeaZlbBeVUlnvchhy2zxq+egGcbdTOTFMP0fovI7LYjlvIuXWwQweNZtGfIlJSb/c7rmxDLrQ8DMa4Bp/e5KaTeYYboOtET/bDFL4iMlPOsm+mcfH8CjwbpfNmswUcp/QNyJMA5UJGHAaGzKE9SuAs1FMG+sXJNOWsLaC59LZEziKtjR3xsv9+CQmfZ7AI3EM/IFFTj6+I4LK087iK1o2T79XnTIqGNCkLesvzfe5/H7mYXzC8yZFRPYpaix5t+u3ja6JGl1xwL9wYGudc5rScAfRenAkeSQUIJfOP1Ht+6VsbfbLJ7FKrnlxz0y5sr50B3N803B1gVdb8W177Pdnn7UWnYZYNodPe2okkeOx9fdOzmPVdTJRNYIa6xQZkOmf/6pmuVF0AgJMMfyHs+7jgd8V/Z/4pdWsC+patW4795Pha894ssSVEOJ0OVGExUEsvLN3HTSa/cnoRgeNrRhaZ0IvIVXRSw1A6WF/hGv8p/apq5OmftG0D08uRReqDpySXvv0a/9QVJptze/QrcMEc/MdbxZ35X8hGLMree3nyvZHFlyM4XpO24rPHBMr8L7jnHnqHtEGp6whbZRILsZqrpRVThW4T7RbiGvPR7XQgbJfxM68qD4Z8UEV+kABeAajFRkbEuVfdSsBy3m9sf6i3Lbf+P49elSGQUj0USVl5sXhLJnI6GVFhESrhwlzuUSQzqo58XsRr2wPxF4uUZr3lt3qFtzF9aivbNwpWTQBmrP1ExTNQq/1Ad6oG9KoulJA8+GIf+O9UMa7Jd2cDouCpHPQ5bgvyJhmzOZvKeiabp00ggVXaIjrB+rgI61w6KPbj1X4wfvnXKsV1ZcymZZpl3IFH9vuGc7+abbQV3+FNrDrC/9cKY2h5WL1aoC8a8bswDvp8Zo7APty25t32DFMLgmdp930Oba58ENI0gZSbTk5H+Hgp92vcnrOPxELfuXibOaVPaYSByZrkhoqlv7KoIHOwpje3nzOJLeR5v325PmZlG8yKZIUdX4tWrtoR7Y9Gwf2L9zvRy3AwBq1J7mHyCdrcTrOkWlctV6IRoMoOn3clTQx5pFCyShDh4W8Beo5bbPjA3RSfLHHKptN9ch5pbePWH+dcJxi9rBGH127bTgcfef1m462QDqeow/Oo0ClI2Z/sY+UZc/mWln/O5apXzAgkbe2kQ579r/77fxwGz39IPg8/4MqH09y35M53ue+OobazpQtuHXHkBBb122q5M398k8VGZt0jMmv23/TWz3UUeuI/+EDJ4uCJrIYJVGJKgcndZdyNtBGNflgVl/7Rrtib2xvt+l09f3yf5GV73h3DW1p6jAON+PqXNPUh0DNWZQjkH6iCoIFEAET66zbdESvDG9v9/6Y+S/h/bymJRzSd/zT/+Nfl1NBfg8Py+r//oAQBPkxH5jghhxXA6qIWAqnA2ph4y73eQ5yfMkI/cDnI7+H/w9rc2huINlmAAAAAA=","face-31":"data:image/webp;base64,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","face-32":"data:image/webp;base64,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","face-33":"data:image/webp;base64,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","face-34":"data:image/webp;base64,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","face-35":"data:image/webp;base64,UklGRvgJAABXRUJQVlA4WAoAAAAQAAAAXwAAXwAAQUxQSKYAAAABgCTAbdxm/v9p3BISALO1h4iYAN5oPd5G0y20myfHKLnGyDlC7nZK9FKmk1JtlOyhbAel7yl/Sw131HFDLefU8yo1nVHXCbW9R32vUeNb1PkStX4f1PtdUPPvgLr/C0I1vgMU412gFu8DpbiEStxCIa6hDvdQhtEqDBfhKmqwWILVCiwXYD0OwzAso3CNwTgE6wjc7Ui0ItWGZAvilyg5RtkneB0BVlA4ICwJAADQKQCdASpgAGAAPj0YikMiIaEXGgb8IAPEtgBiDfRi79R/Iv8o/loqj9U/of5m/cH/O9NhJvle8n/5b7nvgX6jPMG/Sz/Jf2T8he5r5hv1x/7H+j92v/H+qb0Bf7N/jOtN9Bzyyv2t+GP9wP2k9lj/25qb9AHlJ/hek9+JH9n7jy479/jgnJOAuqbjR0sWgB+c/Q20K/UX/n9w79XetR5JLq6+XOY2ZJZMLdNui0+ln7puWdMfE2XHwH5gwL2gqD0oEv/92JLWaZpBsGu7k8kQq5noV6WiaUk7iOApKodj8hRXozjJB8ATf/gVKPUf/FuY0ewp/nlnG6jVLas5WdOiSGXfksGHk2OIzsZ3zjRn84gSBp0SdpQ20hTbtX+u0CoKEvcvkBSRApDy+W3UWC2tsVKl89i6gi9NCOoiYC94zB44p0ia2SyfKH+OabDU5pO42BtSG8gAAP7/YBg//8FLxnupn/B5O4gHtlaRasv+g/fFCxpKcz9bF9PjK1jTVcTMHHmYi8fLH3luXDVIbKPvtUq0VrQZiIbebWEfRKXPHinqO8WQsCWmcXb9kc0ghssCwEfiE57UoWOfi37belCx91vSdX9IOS7eHP/Y7o8md3ulhXbOOV1IBkRy2A/ZUkjIgJxQ/PqwYrBf1wafZSJVDiXvzyl7DUxD8tM9szWotj/Klm8YNSeibSYu38+rBRVSQ9hMePkWgP8IOr+MJf3daOrNSApD+K8Y0lJ9d0eLUFoRLrDhAcLeO/oNo6rXuYf/GHDcMNBSL/4J+OzkC/M9KnYU0alEy9kRaC2OwG0h9p169HexFdaSOHPbWHPRHU7z9u2gNZmdvOz2rWgDAJ5QBlgtuYdV39PzdharivEp+FZ8gDSF9wotbgZoipFMRVfV/TJinV2s+dEsMf3B4/nFl6AeeiuS7WfsGY1tfIThSPH6gkro+7qj4HMM6LPvS5uY9VXK/RGnug9UiPJmjkfT2JRsBlDzVKvY9nqRxv6mOvET8YLdsD8BHbMAta4ZRpKOVnOgWRBuzgb6UUM3N9CnFdWoBJziypQW1fq96Uro8nntsfzkr2ewCYtTAskklkI7Mx/5Zrur2IjQuWiuG2F1YXZPf+MhMdx7fka65g3XTbq42E4vsvImE/ys/HEsnZCtwwKdAonhoNi8B1sU8UK5REXsAZUm1s+Yx4HWcGQZ7p8+B3T9U03JRgqfeYPnDYtLQN4we8CauN8F42Ok7xNOtR9F3s47Nuaiy7u1hORbHHWaHB0NE/zYaUrBBT8WtxutZuI2EA1+KDU6qBaEBkwn1Jf8PA+vu81uf+ZAs5T0a9juDtGLXQcaXf6Y+3MSzSlHH8nsT1hrgRwMRRszG4ggPceX0GRq1/d/xwcIMfu/JeM3CrRdR+Z3gGpUCFAj2QbBeUt4/JWGlKRqhZtWW4lmKZpMqrLdsGmSmT/NMlMDTKgBqku/TFKCGWFjd57MQEMc6NTR9byE1h8jTxBHX+HDUB8coR/sxsUWkEnQ3MmUmXLuJI5nzpgT4i7j9QX4wUzVanwJYa9481Yf+jbOPRU2X9mZVpvWlG6ZvGqANJ4n1xyfoS/a425cZRNwBU2lqJ1c5ceYzBMkmZV1MWy5yRrujzMNs2lhusk15SReMf1VXVvFps6Xq9lKN/oW/DzFqK1ehbmv4YSuNXcd9S16hsjJ/n8h2v465YhW7AR2V+htXwmK1fetoc/EQpwReZkdVKmoZT7PCHQjK/s+AlYWacX0nNCJk0h875Zde1T5q70SL0Fd5h+vQ9qevo4vIL3jdExfQ0g4/MPCCoA2KyllJl3Lk2tyxxrCZ2nee/gCs97vyYsKgsBWVZv/uHQVMfbsVd+Xrl8vDXvWsyGglF/0+CuyvOWDpUdyDRYdaMOgTGM7+mqjesqxU6TRHnohIppl4kgswD4YYvFTjtZOcJOMiTXio+BBXYhrYvlYjIrl2LJ8bT+awass8uMORM8K3w2M2l12rel4imlvqNKZAqZVDV0LPs8BxJdTSGeyS/yx8XoVQLh3VyA4fNJiX5b21qSDGDoxTuhlvuMKu7moqXY0i1LH0PPHtF6RCnvWmeqcX4ncDxCvECcx4im+NzjWQqa8Yj+zimX4d+EIVgb7cQ5h8liQO6FwMvMcawDbaAGQBJG7Ugg7CZee5a8dYHHfw6zc/1GHHw+h3JVaqS4bq5VHhPdNmkq0AhHAczAzKWy/Bny8TQsADU4NkQVgv/S/fkwGyqvGZ8JaHXYgMLWEQOwLX7oFkbRnNEs/75oQb85nrdViTZWDs9vQ6M9BXo6pRUzvypuhdSmcy9cOnyshjjzrPeAcVk9yZiznxWgh83lb8UqbiewmUcgN4K125hAfhUil8UvyPGhD/wAzSNGMGmkKFZyrIUqnnpQPTJLNiZCE//3aFDlLtc2TMPiVzoNeTZLjwT9ihQphpE3V/omdEb0Tajtnu0rFDARq89w1HD1flTsN01fHiHmMpkfiDL+/dBSvFdfpjNfcO89U7DFqZqS99l8snbL/Q0j2bOsnXNIDhk/hb4kuv1V3drqSWQ0p+f/GrEe0xuS+Zknz2Gom/28NdB4RvMGtEgs6rmsHYOCyIaAcuEO1N3n3VMoRG+ZgvkcudinL2/Z869ais9u9vKfqPMKAauaAta8/uwGfvXfrZoXwGx0tE/SjpNJbYIS743TxX/U6cF7TbOP2tOEBXVKsHMxEyuu2+9Aou0G8tmuN4XO9rgafht4nvFEbFpSd9SkPizL/oCC/RElR6w322P7+DribNJGR4A83JJwxnFj5jneOPiJP2DaSM12dbg2iP/tzBfMj5S0CGm4HYi7VTWo7zp8ELOJxrycef7H+SwLeXOeSsxHSb5MPrhoG+acp0HdQpeAu+DcTugXlQJra8K7/qoLanKTO1CZuluM1lVt9DuOdrQimq48VOLwUY7NM3pMGMriMlArxsq2ZKa9Py7bkMUeJIMNacbCka1XSPT3BP5rZkKDOW9N2Q3Piq0paOY8XtvM///yBZnVHHWPjwj/GQ1+ZmQ9+YWmGG78/lvNsZAoiqjE2JvrCp8kxOvdbQejrDnLZpJwmhX/WkWPyAzjipGGQumlak2+WBXNn/9VBPwxq2T5qng43p+gAAAAAAA==","face-36":"data:image/webp;base64,UklGRtgJAABXRUJQVlA4WAoAAAAQAAAAXwAAXwAAQUxQSKYAAAABgCTAbdxm/v9p3BISALO1h4iYAN5oPd5G0y20myfHKLnGyDlC7nZK9FKmk1JtlOyhbAel7yl/Sw131HFDLefU8yo1nVHXCbW9R32vUeNb1PkStX4f1PtdUPPvgLr/C0I1vgMU412gFu8DpbiEStxCIa6hDvdQhtEqDBfhKmqwWILVCiwXYD0OwzAso3CNwTgE6wjc7Ui0ItWGZAvilyg5RtkneB0BVlA4IAwJAABwKwCdASpgAGAAPj0YiUMiIaEYDAZwIAPEswBlViPkk+M816t/5z8P8qMY/r+x8f5b2K/oT2AP1h6X3mM/aj9jPdf/zH6m+9v6Zvhd/yXXGegn+tnpfezf+4XpG5IB4Z/5D6me3+9iS+bDv34/SeXX+X8OdsXeXQAfWT/ZcZ31180f/Wccl5V7Af8g/s3/U9Rj/f/yP5Ve6T6Y/8PuF/rF/y+xx6M37AOS3l9rf2rFzaf5B/3yJOD/uetUXyYOfUhLgoFp/wLwwZyqI5gBrz16eAKM3z4SoVTgWIm3O7tjVaeDezwooQJoswyqmV9i1gw53n7FyREApFHpUlyipFfDFYIQ+VXZxOgBE6fENS/utCr0TplaBDO4NVjjkJoW97uzLeU7hDeMpwfFFiKxqZf0hqhQujHQkrOW91eN6f0ITV/64Eet/9TQ50kwLY6NKmoAkBEcfWBx/uBUpouvQowrJN3pgAD+/2AbqJUepz2ZIzKadtUGg5DbcQanYKxVcFR+H/oxS6G9mzMCDndoRJzMiNOj4uHv8PfBcL/bt/koRGUQCV7eTI/Onx6FN6TCkO/d79qG4qVzkv/NjJSznx3r2aFh+HTgRFkDebscnTlSq87NTzSbIPKe7NW4Uiu/H+ArjFRRElV+kJjMWmEh5l58NovrvmW7nvTwpZoq4HUkuLZQl070wko/xrQ2Lea7nGujlVUZZy24JgesLNGoRZlqChpPZOkAB9SVdNnquTj/+Fpxe23f6+7/4/jCoycPk3weZOEJ9ovr8rXryoW/A2WXN/9SLIHqsqDKpZu3+AIBVsuUfWKPV/QIp1SwxpigfYI3DSOBwS8Sw1P4arHGpaZN0Qxf/2aM4PuApbmtArMmBPaPzSdaIHHdePPgK+te5/O8oPQfZeTe2i/c85o2Yd5N16cY2vRw5OGeK+pipKqvx2YxuS+7eZ6p+LxP8v2yrbvVuPs8UdDfomQYUgoOUOykCJf2uSHrwvGxvOWvvNz2RvkAU4n2sizR+tgkOQSszlkxrHnOuTXd4KBCbG/6ZJKqID/xrEtMUQLOx3D2KiXwgHdOpt5adlIABnbZLA/p8MJ2DWNvZD2F+1v4Xp/z3HOk8hilGO5lDZqn7KgyHijCqy7/ferV5L24K52auIPo4e7Ifc+WYCQRE/yD9NjK8PuOTKGdpVurcGf+rba928o3XDeopjZ3+jY52979l/g35X1+KKk4HJ4kxBgoYu5MR1ohzBehhbqZwBbPaM5kM9ss68xqaa/5FcI5LCJDJYezlDUvlUGZtdnuBCMO4bgfkLt2//zYYfRW7m0Lk0RkqTRzKhCF9S5Sn7nfozpA2fZFI6CEPa3dpnxX0qYw5WxRRUoDe+Bps/uBztBJeez235wsB+dYoPBnqaBGPh1nqmfQbirBtQeAS5Z87bFjxHIyy7tio0KOmPuT7AJDQz71xtOU23rmU10W9TZSrYIJm9/Cdj6HQ5tx2atcBsJD5bN9+0G/960ClsP8n+h566MlSdcqUrAc928fsYo/0F/ZSxUCJfs9ie0+4EM7tEj28BxINnhheB9Ito3W1HAZTeesXTKT2SEM5nA08LbhjApZBHevHmTom0Q/JXKKcTP3G/j8D8qqJIfEaJxDiTxZLO4EhbnoSDKC61GTv8f7nS1r3U5hJYRhRW0Au79kYx13LwxcHxIEUdf+b85ev6XVnrLjJsclmdON+Eb5pU+93izqhebErX0zM5cm8W83x4MzQ723HsPT2twIrwFClOHRjIUUfUofeGCVVtNJp8Ou13CZQonj4zDzRYUuaIPuXurajLRUOxjq3Rvog+I+/zjG/PnuLueTwRzP7tHUhy1QNWJvYI5i7b+EEyZ8wSkZUcDJIYQAD+VwwYmmOKhLuZ5bIPkTfndLLkOhVOL11II67JsTAMfqPD4/iF1OeahvkqFNjkW6WRJF/n01/Ak+xl5szR40IRo3zKkqzVqacwf6bi8dJxcCZ4YtYBEjOVmZGofyKIByvAnLBOrg830UFOOoTulc9fl4LQe7kxlJnXGPNKsx5CbYkK5KCnnpJyiCp0sDjV+K8C2rbtV0KfFWT+i341uBBGJxaPORxpsUm2Y/88dP4U2znCrVNk/7WKYVr22VlqqCcavLhMJ9L0oLjW6RiGh9djNqQZsdM41ocgzfCV3JVnqOUssio6fyuP5w8bdzcSRc654o2jlz17ezqZnTtzbuP4qgZKTE20bAhGtbF066VOfcM31/VjXn13Fmg5I9e3KZrLHJ/FM2cXpFwlhjZ7z+fDljx7+TBcg6GwLfoGm8o2oC90OSptj/4E3mpTG42XfZx2FcFt+SVVeaqCtU+J9xTPKMeTT70Lx9+y+MstsAVHvpT/5V8Q+4RYy1JKsphg+AMOPupHdkp6hM0yzwQRQveDGkd+XvjfcVP5HUxoiLfC6qNEnm2Vyi22nY+DX48bgHsflJFeZhMSVYOxH4qyuWb96oIVQdUW5gX9RvKP5cnuv+OMbSdcXsf/9oUvAcnnNZKI1J1fqfpiVXg8qX+Ac71XRxqVSCvvHl1oB25bkZt89v2ZD6TVIpR/kYILZJhjV5wGKZo6UklDMWvfKe1WA8KM9M23U6F4VcOCcUN8bdEM/lMoLBX9GTmnWr+4afckFel5tEr+RLuhrH9Wgn31Kru1MmmT+JNHgGJdV5Sr6hde8P1Rk54zpmfwxzV3CbwX3HZD2P/FNULIDPDeLzU4aGr05pmes7t/zWXDQtOf6PvfKSnLs3d1729Z0vXihuYnrM7Y2A3ec5jvfz4Xh52sk3XzA6GcgHIzeArajIB98LcfzeyecOmSuhstCSo2MsytRyijI2toBSypGijkZOlUh1X2f7X8l7navggDNPMm2yGKi9fMz1qJnlV8ae6CxhR04zcamQtJkgop0GDwJ5Or1YdgiUBTWv/w2NShZNCRxJ5hBl9DAF3//b/qUc4w6PLL7wV9M5m5lxx/uVJnzUibMVoPNC2gIAPz51z5rGt+H+xwiOHpqoFaWfdIolHC/OcKloTokBm2gnShQ/rZYF1XL2yP87+716HhLlJM8EeM2Ky4okCYv//nAQBZPMAAAAAAA=","group-1":"data:image/webp;base64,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","group-2":"data:image/webp;base64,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","group-3":"data:image/webp;base64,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","group-4":"data:image/webp;base64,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","group-5":"data:image/webp;base64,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","group-6":"data:image/webp;base64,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","group-7":"data:image/webp;base64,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","group-8":"data:image/webp;base64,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","group-9":"data:image/webp;base64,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","group-10":"data:image/webp;base64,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","group-11":"data:image/webp;base64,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","group-12":"data:image/webp;base64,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","group-13":"data:image/webp;base64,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","group-14":"data:image/webp;base64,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","group-15":"data:image/webp;base64,UklGRsoNAABXRUJQVlA4WAoAAAAQAAAAXwAAXwAAQUxQSKYAAAABgCTAbdxm/v9p3BISALO1h4iYAN5oPd5G0y20myfHKLnGyDlC7nZK9FKmk1JtlOyhbAel7yl/Sw131HFDLefU8yo1nVHXCbW9R32vUeNb1PkStX4f1PtdUPPvgLr/C0I1vgMU412gFu8DpbiEStxCIa6hDvdQhtEqDBfhKmqwWILVCiwXYD0OwzAso3CNwTgE6wjc7Ui0ItWGZAvilyg5RtkneB0BVlA4IP4MAAAQNQCdASpgAGAAPj0WiEMiISEY7Ab8IAPEtgBjV2OA29Y/Jz8jvkxq/9V/Bfrd7IegPLM5e/339z/ID34f4z2E+YB+rnSi/rfoD/ZX/nf3r3fv9R6j/2G9gD+5/7f1p/UP9BPy0f27+Dz+u/7f9u/aB/63WAcAx1g/xe89/LB5Y9uvWpzl9emaD75ffPzE85bwz+GmoF6q/wv2qchFofmHew30v/W+G5qZd8/YA/mX9C/2P2nesB5Ev1r/Lf7T3AP5R/Zf+H9zvxg/73+M88v5l/gv+3/mfgJ/lP9M/3X+E/ez4zvaT+2/s6/sg7cV9B1rjwU6VEBjB4f2Ld7fvZy1BxjzpgbP5QP1T4v7L+eyrnBLPpYefgkiJVMbpR2+4oMLtNnNKwvKDenN+2K7d2m31fUwhomcGMj2uuoUUODtjAofi48LbfR6zfGU8VeWa0GAzY7FL4P3IXqS3VgxbwfN/TW5ll5XeiI0kAZhhp2ESwpPh578xsQ5rP9ZDlOHvVj3/HjKSe12wrJySNI9BPLTbTRdkJIznia1ZZrTx9eVVJYcDp7ilfeUYXN5i4ktV8IAAP7/YBnD5uolMotOL4ZP/5Sv9eNBvPBbOM0cU3t2zFc3HH7YkrbVzmYcOKpl3v5M/uAtY5aXN0faaS5L6dm/qdHXzzcBfb2WmL0ChrT/z933rZ4BUhmMhRusbI7KhcrXTj9JkAxAG8QnEbLuYE1oYG0imhV3tBRrxLfOW7+lyPX8/83IX0rUJ+v3XH0yqsPgrCj9EALUMbmerfXuwcP4gC+DMyF2yrqRZ8wBto4X24SmdbbzP2uZGJhbnPrEewb9KWVb8qyqsfhtOA/7qX8xJPMmtol//hhlZmN6GF0EWgoPMoxAcoJJRmuLKJp9uScoOo8Gzg1xa3QPZ5GZw3acH1E2+WI2T0pkb7id+qLXp04+d8NmrKcdL8VK3I2WqK32v3f8wpKuE1+zgBwlibeSFraZ1UYzHoov96Ek10x2+821GTyTMWovxlfYRBm1SBSUr348zFUCb2CCO7gi3Isu11euPtydQwu3kkvU+ftaUiSZjMdrYDrFKrn9z424zRLI1rjUh2iuSwuuixu77oZ11/1tweZAV9ee0AIJ8lSEd8KrJBx8zXMOwR8DxIQYkUNxXfFv3ApzC0ETBjlRAneKYH8Zg7n8Xtc4gImpuTxZZCiM58BJA7KeYVzfRX684+f6wdM01QxmlEZ8n8ESf7hRyHwZsBu2mbndqyKWxFFFN0BtPN1s9aCmJpc0c1rUX30NNXuxdqTFgpzDx3LumwTm0xEq4Wik5U8tpxeZxi02a9e+D1TDsh5VsUU4o96ccAIPBkwikHq8G8xs9yVuzm36hupK2b7DzLCRn83qkex1y/FizXOXspaN+a14eU5rtkKGWe5te5Is2X0QXjvIcO+IvAMLLjhYZ6Tk/nno8nQF2TbdN5rh8kBwOVpkfjPRS6xK4crYjrfTcmyQxPYCDRsWanfqlF4Zv4V6xv3kiXl7HcQQNB0PpfiX4OKpvvK2VhOBwZLSXTFnaa2FkT1VI5JgTVunEoHeXpFnxJ0sgAATUDd7bIuJmbDwsUapuouOgC0/ABZ8mr14cDxh7yzmv4e534XF1lgUzRrJaTW7XcTBXiqMcoXt2ooxh5qENEqm4nXilkV/GAW+2RhTFxX0BaHC6wpVRgeU7+0k4/e3r2qbtfDLlL8MHEIEIm/KI9SGXONCk9PEiMJnBahxs7kj9JiFqwT512+BTn9Ln7zow4kTxaSFJCW4u+pyTkFXyZ8VvD5/sJl7jJKMeAML/gouv7nLpd7Q2IfaiEZS9+AVLqEng1bmWjnJJtcCCiB7ku27aaeVFMgWguHB+dBalNUXxolXnR7fQX4HmTCM/5wzg5e2YE/i4CoPBSDK7cYvgp2rxfey+ysJzJI5+b3fpJRkYiq+Yz5lyy53szFqn35jWrcwWW60CTl6HAOux9mB05L8vIP1y3bNYCZ8MRiv4YXQyxHcC8pNIH95v790qPbMu9IDWMDeti8tYZQm3JsK/cN1FqkYYiA3OEY98y1VtibG3XqvAQN2vhkK3F3f4Y5VsdD/SLJNUYtAzPYWx3bSSwtbA9Pz+CZydTTqrDZDER4jujfEWwvdhUAZGf5qyMLOiF39+h5TWV3X/oLV4N89pw/ifDMDaudQbuoFJg0BqxtSkXCnAo14XTT2fZSX9fanoLjFWKyAaePM0qh0idEB6J4J64tREyVTNKRhxizD07BYrAlQGdIsjz92Rrh1f13gsBrpppYPHx5vZC8sN22vFUFPxe9lzfoXRuf8Tp8NzaK+aI+vO8xRhuRpDEvjKH9Vh/4WwUMj6HXneNl7p6XP5dqot3Zl/cMrR+pp0S4TLN/Ym//9yCGed8E6ZvIHCpcT6JgHEX72H75QqZCXhvEUFjukVXfK7AAoqLiJI2HrC10couZT9J+d6mNV33wPeMXW0WJosCMvPk5OLcYV5qCD/ZH7a/FU2JcYOoa3FOLfzo/cYInRNWqCcyiyLzEgSCwFrFnEkkgeipGG/jwc0rWVuOpQ1hFM0r+gUSPMCcaEMzH8UjorEL0+CQcmDoxcUeN6OB7wdebodfCr+zR+JZQhOeTLm58JWWzBTPsym9+hVndygaERNhDvgfedlCnVVw+40livbeSymBCd5yJ/9rpKUSvwHh4zsmM0wkxxoJd/3M//fCRPy8TrTbQkE9UgNoXGNuLVALHRrLDOrpxbjfaasb+AvQ7MdpCY/4AnR6iY0Lp3ZqHkFrB2nnuvfH6uUsuakpYCFL8bf/DpOM4LM7Fpxl9Sxd/XuWcewjLcIJZ22DUTdhQkmIw33x6kb1b23da3VtLRIK7QjE2D8tW373P/bYEOygEOYbqqPRDPyxWHU7mBb8qzEDgG3cOLOcCoBuYzGqLbDpTUebXu4HJTp/NVoGQWR2Fy0TOfp8esEE/M+EziSFkD96fJB0pj0XfFATrdXQPGqlIxtJQhYcbf40WzyYnrVMDVYhvBvx3ghqNK0ITJE5OilJRqkjKBpE/zgmTMKfhiRVzPIXc39dV/9BrZ/tzBjWYPCBPJ/3kXxdPub1hbqd/v5/oGIUuhfhP74BJQZ4px/qg4j9PaNLKoabxfMrRi/w1Dv1lepT76cc9tBWRV7mLsjEs6vn8uMnac5a4SgxjbiDCfKP9htVPo5BKY92JSH9Cq8DPttDYkg8/+VtM0NNo7+izZPf77j7+Z+5xpf44R7RUyhpJXzG/8ekkGkpigb7pn6TAZyhN5grPaTysMFpLsldRGI5a4/nolfuUXtKleZqfO+AEoW6hrK+5Fo8XkgZTsJ8c/8PC1Zn6STs4QmA3BAyKsLmxO98nao/kmrZb3783SIG2D6V/gaaimuM7FzU2ISCBOMRv5VKV/iq+Ppu/RBTEIeY9FTNbWhlUSeZo+zQGdcsyy3/2EvA5zVYh/k7zCEClasn98ys64MPs0tmUuYjXHHPR48g2BAd63BmN7DtA73qiYGWRrcxn4Bj52VFqqoLiMLCCcKZaEA40Zqwn0ecAvqZz4/7/iB12wQoVa9U20/aYtrZ0fOIV3W/VR/2hf+RX76IfoKrcwxZAQlxBK2tyfNWNEPbtP0bjh11/oCRzJ2AnIpwbcVdZnHyHHSuRBjQKxSxOKUEedggumfaAJJr2cXys0+/QaNgcE8X63MnuDrJD6aKENjLWpAthDxxvjN+0/vR2Ic66bpe1QOJSrEsD4JPkDfu8b/XqyxPtbUbf6RwkobaBtvvRqmvz4Q8TeMKBlI4RuqR1ZVfSvNdBktBbF5ZvRLSvZTLWybQJIFhMFog2dG2aL2V0PyhJ88V/YAdV1J0DZToiVHz+Qa749ugdlNybCenpQbpEMI8tSkf0gi7+yUVFdB0Rf+tH+XE4wmHJCdFEdxBOKm/vW6sRFI8lPYuP7bz0DZDn8qItI/Nu0bnEeIkxsTNaVKPFQ3/Jl8nGA50qLnWbDWgXidPx8z0aYsADjMmH9gWvdiJ8yqMcUxgzTB4dlQp+affDKQU4Ig5ZVxwP5Z4Hx/57rEaVJPRIql3YulnSeJNKe9T59bMW4BEQZRQmltEzW2/TGnAiY0fdFxKr7JkykLeJ1GPBcNz0G5GnSX++Znp4gf5k7tn8xHnAhtNIDthCft8wZvqHxDSIpyISavkTkBpmvgHOl55caHMTRDRwM/gwRGjRDCvigpDUf0O1ovWyQzdt607e0NXmNAZhLf0Qt4QDvVnVgGhUIphI1mlWkn13iEcyq70I9bxua+hdam8q8Oad7sOXmXYIPms5cYJ0YaJfiXTmjOnwxG/EFsDH9ezPPz9UBNtIMzYOdFX1jFI1VTDy2WRrv8oG0hVHjPdjYfIKRAOg4y2uWuOPicvKNNzchLMVK3kuT4as+vTcrlmEU9FAb3UZmdsXl7MgY96SaNAAAAA==","group-16":"data:image/webp;base64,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","group-17":"data:image/webp;base64,UklGRvINAABXRUJQVlA4WAoAAAAQAAAAXwAAXwAAQUxQSKYAAAABgCTAbdxm/v9p3BISALO1h4iYAN5oPd5G0y20myfHKLnGyDlC7nZK9FKmk1JtlOyhbAel7yl/Sw131HFDLefU8yo1nVHXCbW9R32vUeNb1PkStX4f1PtdUPPvgLr/C0I1vgMU412gFu8DpbiEStxCIa6hDvdQhtEqDBfhKmqwWILVCiwXYD0OwzAso3CNwTgE6wjc7Ui0ItWGZAvilyg5RtkneB0BVlA4ICYNAABQNACdASpgAGAAPj0YiUMiIaEXjLZQIAPEtgBk3aFCt9u80CqP2z8PejN3sxgO2HO//hfUf+b/9j7gn6v9I7zCfs5+w3ux/7b1Nf2j1AP6//uOsu9Bv9oPTT/dP4PP7L/zv2x9pD/69YBwDX0S+SP9o8GfFx7W9wOSJ0F4qfvZ+Y81e9n4w/2HqBfkn9D/13oNvhOaH0n+49QL2t+pf63wdv8z0G+vPsAfpr/svKi8JKgB/Q/73/4/Zf/qf/n/pvyZ9u/0t/7P8x8Bn60f9X/AdsX0b/24cjJ9CpQxclvWDx2x4pEv+gRhEokBchP1TugzgS3+ppr+G/+J1t4X9GAbwKPjmMhQIbOvxN30huFMC92RnsnZ5H+j5RPfPAN8WeFvcjXQBGncaVTb1xu4tbCte0+DKZ564H9NG/dBzTru5Ey1cNjIHjADlr7A7l7bzBQOuJCQdtfCqO1B4eSCFS913VhHr9P5QXqchu3oDCt9tIyPFaaSG/0l6VaptIu6NL7IElpxZtia+N+a/2KAR/hxrVg3nOqTvcGsRG5ApvgQXDHZozm4zovj57bAAP7/YBsn/m/7b/ymDPHQo6MLuok+UdafbGcj9rfF3EpmO2+94I5lgn3rYZcnRigOfZiPsi8EckWolWygCIo+ZmHlal0hQneQHcZ7HUf0S35N/8BiPf9Eve7s/+LwdJ5Q4oLJAsWH2ff+XetZPB94dV/oRFcpjozAIOZPf/KXW3/NZZ90D4nCkJbADJXhmAoRrQGfDEceaXBnPknmsZsH9vjyL2yUPj41QS/mQaQWB6CboIQ4syX5+YT2iNgME3IaBt69mBgO7YKZ1ZDVJ3AqaiaDtN9GuF9dBXDwRcAXDEvzJrWOxFI0KAj2R50ZVOYIt23GMkFT9IODaJ6WR0LCop7QTiKbJesuiayb7WZlATHN+jUD7dwvSAOU7tUMlEzaZcqUCe5qzF7bR2qhmxE/uAhSHS7K/hQLwQNvcBIUXvU/ZjkqlJI2PeITLUjFnOgID/l6A8f86rfP8/L8p2sdUzprfZos0pkUo1lN4iDr3InjzQYsL5Mtdz7AMXnVdg67/7xJ1e8ViIXkW0L+jLzwpM1e4mXb+v5Eon9Hno7+4dFvhcXKLQ7KZLL8tMnEvfwlL54mrEnHEPGb5Mw8Fe08Twszn7+5TrNJhUw4RH2288bDD+aiLqBPVgX11Ydxpv0GPYIQkNxZc52k+nb1pb26GW51sswy9HWdwW9Wylfav7IBwf5+WS8mitQ7V20O/8TIxUKCpl4GT/NpOmNgPkmPImrXFBAEh988A9T7SxEVzGGUglOeQqMBQe3EHL7vwndPy/MC3BFdu0cbGrxshhvaeV3d2MvL9/wlop8P9SPMPC26rRPyIW3WuX3MV88ru4M9n//xspmlGluzIK0wI81YRBhSz+RpfCmepHa0MIAqr8GJp2Nsfq+pvA+7ALoGLtxFgpnHOxbd8RGnIr7e1jtK8nhHu9cdipckf71WQaGDKFcVKVtQ31v4267HsBhaeam4Au6phz4Zr+WwQOyUggxxw20PGGXZxolyiafh3nxWnoQFXdZ2lZeGfgrr6ja/McuwHWUvphVmeIpeEceoB3tjdGAWJzy4jbof0fT9NV5jMsGy3/BQjyzvJ9IWHliN+wlZdzFk0IjfRceiJtDj16gn5ol1ROh/l1WQjiQVvk9t9HHXXV6vhdJBHiWYaEtrelPWkHWE3eLoyGek4U/7dxA6n+tLtEeoKzK0GuCd64pt0aspDlRQjzK/pbwNjMsB1s42a/Le85t/s8GLJWLjrJAlv87bkD6IdSjeUeXQx0+UglmEOixjLQ4ONnHxqhhmwrFB5bHButO62pQBYxlLqXWFymt29s1oXADx0jCz7Duww4eG1/2h1cO5fI8FbxEmZEe1phH/f24airoSTXupox8Dfc4DdLazyWdUxbKT5PsR758/YPxwJzOan+WPvsckRoFjzK38s4mpWc4ygS6yiqJQmojN7fKQJPT72s0UacmGCs03KTvxwUeded/Gv4Hgk//dr2J88K22ZtDFmWB37A/p+urrWVL+NIwaS1fN57Mt2Fn7ZFokq7LKAsRNLx6yMRgOcfYTVdYm5g13xl02TSXSGtx/2e4o1jLDr+EKGG7Vko2BjTCew7dj9o8PDAsUgbL1SgNdgMiQA6McIWi/dzAokJk1K8wW5PuFzpfQT8mkDZ5r7jMPywFlHXFrPe+Kly5H46npvlZPzTkJ8pf1p5gOOlRoQM2Cf4S0edmx1xMPlK/iEt9/xwdOzbWXgsvl0Wx7IatXx7tbumiJ7lJ6jLiOTvj8C4nrPTyanZafwRMtDhoLsj9/GazmMnCmm+Y+fdn8oIjFdqZQV2+7C6ONprvmvTNWLy+1UmzyOUjO6hGxBkTMP7NXMA6HHSCn00C+tDJxL2BX6vObZDj6esygyOw82Tsu61OudvRfLhwP9zmcvqrgJ5fJ2/0gF4OeX56DiH/diROwW5mJSDWSbEG/XY1JHS92+qK1JGA1lo/5XOv6KsZKQyvEkbp/mGgIaby55lMisornx39f691dusaK9XRSt1rK4+PJIbpJWi+or5Hup+XwiA41xZFbdmDaoA1bFeJtCoAlghQSpiDCOmV9ZJECPjLx2HvXaRHgV/OVffDV0Zj82r/0gfw6r2kA1asMnvCh8WUE99cU00MNZZJVED4/fDHUAmtCr4QUPOO4UibXqypf+NgngTWQzYDvIhKNbrEPlQlKhGG+p5stfCQYSN0OMNRhuAVkU3Xo5H1ItKZ/IyyOVBLrRFXcbDBX1xW1oXrXWC1ttUqt9jA4N6KJ0wNEs0Nzz3u14ON/QTcMZBaZsOj6gLLCQIm1RhXEivvll+7y1WTexIcBzrPB0EzePif+kaWBZy4KG4beJudyVNqFus5aFnDLZsG2l6dt1n6GyyliwZHa2u22pBsfkj27VItslOlF9lo29RBiAumEw0gjLi6ij57HSyrMnXBjHfa3/B/FtOb6A6c8EJ9uzfNr7/mZjySh25WD6ld+Np1mkzRFrQrMS4zbaoJYclDt0/4dqUoc6+mE3sJHx3z/P3D7FTm9q20urk+QDQAXDBTFUn+NBgqSCsBDRBxrDPf4dZKUPIPBFvly39hiquUS7jANs/Qa8GmLH7GxIVffO6HI26XX/NVHNS7fomunyUEW1GdDEKBN7ybkXSLukXEf1k48dctuoiny4Mosi11mvxMbYbNezXeOYCYXmYlBXBQ4Zseen+qrrgPcpnHwgSNC9Nk+vmRAe+caNhhj39krS0lmXgsJN8rDbiRR1zk8lCiA3oqjmK+8l/Cssm3BAyY0CSBd7pYrzZvlRlu2MsRSmilfQ8i+fISsTnCv9P5wODBQD8PZVmP1Sl3KWX/v1oGgKkrrzrHxCJ+PkNtkRjk1/+YWL/UtnT+MdgkRe1+9+qgwM2jdw8/52OqHWZq16cMqYqM68lEcq6aHNFgkVeBas3wm8Rz78S5vCyVZwvUHHNEW+gIa8wrzxFa0D85+dZb+m9NvONpjseYb+b2vCj8z+CV3g+YOGZ8at+h8l3axC1u3+VhVhiIcAh10j1xJMLUYF7fedPgHF8XMe7WittVwIn1+cGYP1opdnDX3QGdV2Z35lJIE7f87QVoiT5wqyCh8/nZiv3+4qzsj9GgQ6FEwjTMBCwtOBN6OSVdI/PvS0o7AJVI5bCgcXLvce+o7GgRj9D5fh0xvB6pdV/rtrGVSG88yfEHWBYtOyz/7aqKUE7EHFQdfmdvL8lW4EV2XhnBwKkbJCgXOkBnf/n1GfwWrAwTYaA/5j6nDz2jWMRxY/V+UmVchWPo/AeoIvwkqLYrVh7M/0VOe6dJCnLWlv2wi9bS5vzSYY6eXvH140hYEOFmC/dVABtV//nVQ6Mf48lVUI7RiCWL4OYBGf3M32UbNqodLPhf2kh0bDa3fdif11XVCgrn/GeBHcAip8uY0kImPbsO6ofBr570u5SX27xgU07+QtHOlgWzDSg4YFwuVa28TYTSk2pjmY/7Rg0I4McknfDULEpdCk0+FSpCvRuWT39ucs5FSvmyDd7QoFhBv3xrTw7hsPZ4ftJOWo59IbearfdA1/7wUUvq9BJmG3UeIyLjd/3rmXF+uc21BBnIxlTHjFVkVb4BU/HHUYUHCpG3O3rJo9ZwOd+9B+9YjDKfZpexWc08dFZX0Evo4IUJz+CpdokSv56d5tNVYIlPuIwLDiRyM8r8uG9YbTsUGgmFh272GczUAOB8R4K45kDN0BO/U9W195+hFjjWzLaGi5ahm22/4AAxcqeT4Cn9GZkjM20P379JRu1+E1gZZapF84dK1CQ//9ST/IryTjvqdP3qzMmZ4qzarE8pbDl/pFjF/IKDONGKAIKsKouRnppeQeQVUOAcUFIjQ3LnibdyPvNWvn1HecUptSzVB6U4DzgXrbYpW7cILCyHNYVyXYi8PzmkawAuNuBoNQUooMcyNVClwAAA=","group-18":"data:image/webp;base64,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","group-19":"data:image/webp;base64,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","group-20":"data:image/webp;base64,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","group-21":"data:image/webp;base64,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","group-22":"data:image/webp;base64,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","group-23":"data:image/webp;base64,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","group-24":"data:image/webp;base64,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","group-25":"data:image/webp;base64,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","group-26":"data:image/webp;base64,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","group-27":"data:image/webp;base64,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","group-28":"data:image/webp;base64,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","group-29":"data:image/webp;base64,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","group-30":"data:image/webp;base64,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","group-31":"data:image/webp;base64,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","group-32":"data:image/webp;base64,UklGRi4MAABXRUJQVlA4WAoAAAAQAAAAXwAAXwAAQUxQSKYAAAABgCTAbdxm/v9p3BISALO1h4iYAN5oPd5G0y20myfHKLnGyDlC7nZK9FKmk1JtlOyhbAel7yl/Sw131HFDLefU8yo1nVHXCbW9R32vUeNb1PkStX4f1PtdUPPvgLr/C0I1vgMU412gFu8DpbiEStxCIa6hDvdQhtEqDBfhKmqwWILVCiwXYD0OwzAso3CNwTgE6wjc7Ui0ItWGZAvilyg5RtkneB0BVlA4IGILAAAwMQCdASpgAGAAPj0YiUMiIaEYCx6oIAPEtgBfeYvfi988yKp/3D8P+t3xXjZ9nX9T7qvgb6hfzf7AHjAfqr7rP249QH8p/z/7Xe7N/ovVL/ZfUA/rP+I6zL0EfLr9kr+9f+X9u/a3zAD8L/DD/Jfjd59+Sj1Z7T8t9m7+m/Lj2Y76+AF+G/z7/A75WAL8u/o//D8NzVB79/530W/9bx9vmnsB/z3+wf8L7qvkS/5fMl9P/+r3Cf5z/YP+1/gO2V+yXs5/tg6J6F4O4KqXaSaf2PEoLS+/fAYPmr3cxAF3yTnq/DTbwid0KD6zAOLSZqMj61uAGXxOh2LnKAL7beRsjsaTZ6puHh+H834Z+ciU2HUauIjgf88ReM/s4nCgEPsC0xF7LhskZxea8FfQk/pagGLhiI8uB3rujWBA5QizRYlkTzC25lsEVwA7TC6x3w9n2nela0qZNFznwacLf9cEbBy2Upkxmd4YhkZKxvXr2w10H81WaPPF8Vhjnlr++AijsnktzZO7Fk0a8+GkFrWDCQAA/v9gGFX9rPxaB9Wv/VndpgeUqHyesXh4t3+k/4cmmokC1wKwwO069gF4gvYisu/Xpln4Yc/JEaWifzU4fpYa8ABUS0TyIt9MfLDdWdg0rv1aeRPFAauCoJO7RyvIWDYLdHBnYLt/coafWVHlFNJKm6LDznfQK/1HXTKcG8h7K5MYUtlKcuFppBfpwJY63Tnzbz9frkR4ENOnF9WC6OB/9gcixCVNmB9kzPWhjKRlROgs9i4AisYNIErrM28v/097E0TaEUDFopOL+ICdRv5Azva6MZfVXbAERqhjJlL+IUwD3D2rnHeOh7ecGivOqd8jvCCskChgf+72PzVPjjVRsZhwJgSQnjGN4fSPJmf/lNBT1y756O0mg0xcZxuvZ858mam3/pVwF0VOxvmMQGAe7IogrmhH7cLZ1X899+TkYn3rL82E8sMxfYbSIenGlQ9KUbXXe238Wl01tNAUnoW4NWWxvm7N+lv7cbxoEh/xvS2kNMa196CEADx5DEEwn3ZsxGxTvZFuDBFUdLSs3yt3zQ6rflUn/HPwSsKlE7C9O9A/2Jjzb4kOJvssKMjWrB3ZKAP5OXx7STtWaDl5DhMT39rdCMhzJtRoFoK5CsLe4bPtoPln5Cl8z+XxzA+fJwRFZUPh4Hm5CNZV34hyU1Xb9t4xn5UdQ+y4Cy0tKm5/HS2nVGFGDrS94SxSbDdr4osBrGrYWffI+G/QLPTgKHuzd3t7w1l1Yi3oe4Qq5Kaudj+WXVD/Uy/9DWOSIgfEPU24rnE7rj988ClY/55a36Tww/BYFVCjsM4O+/MNhaNpNHkIJhSx7N+41pDVDPmGkAtbn8vNbldI/oWG8V8br6opFn0kpFV/N47zklymOqvHnMeqgNAQFCYotfl4QisDHriUfSs5js5RxexoF+di5RgbV48yPK8gDNoyQOXQTYW+TEVOCzFs0XwjhyOoGIP1BHWcl04XNFGWz5u6NZ8/jh5E8LPSW4d2gYYespu/8+ZFvtEec/KacKni/BtQ3/YIihO/HLH8bTgN3deAplASjR9WySFNz00XaYhXzPfP5SItVbm0m6MWLgTNgCJ6yoAYQrYpTXLTxIESV2ga0Oq5yj4wp8X+tncCwdVNNEYer9/xlKMpgMjkCg5D42rDphlf2vF6feUzn45VjnaaBeBIg3BfVAuyD/tzYRr0LZrushdrrMpCt0WFa5ozlxbosrvEvq130Jef9cp9PtnxfgzdCSaLirOQuhQFLCycpVG9mKnIWwd5N9wII3APN2/x2iXv++zqobkt1zsGvAABY/XCh1odFKdVorjKfRk5v3/oCYTfbhVxC9uHbTRqKd3Vfth+KJHZTF52VTEg6wjpeyigJeaUVEbZE88G9X0HHeeQ6+S0d2iJSrU54/kFTYGys8YxWF/yPn5RmaoB8xzpPeU5WLXOjL4rnL7ApDCkadQoosaw6E5H5lZFqKCo4viQ75x8/u9am3SrvjbludEV3xQlFE2RfVajbWQu+t1Sby6SQQmZ8zWaiBnRRy1ui+s+86AoB5m04mzPKlugYRicaTle2oaIyd/8e46X8oxHPjnkAS+u5JVTDCaj62P8Vw51avVfr23pp/Z+enySsZYY03/x3d56oCBfpiRLabs4qrr5JNefz0nzqgZvcpn1dfj+T5+HHjlinzWcQB9Xbn0q+lWogU8o7JDiftGMTraZCOkRlPeRAV080wjpmNa38YHLQFN/B4QND9iuXTYZoKNd/IF23sSOMo591F/CIM6TbpcubjzClnflNcwcqTLoQmya+HDX+6n+rpiNWbRoX+lsnR4jtPTdysSmB1UGCviLk8+uqBUO7+Wxc7i/aDYXLKdKP6OS8bpybEIrqpr2FXrbtM/L4DXo6VCk4+mw6cSxszeT2HfwCca7eHzGO+cc6xapVZ486t/iAMAWwFRL55DBoBMIelQhK+PnJTiL54oaDLs5bshS1l7PSz68UcN7P8KfIdiE01WWnq86oege+sng22TU56p0QrE2QfAIvihuh+V83wyfmhexAhz0NWvTTHOb+hyFldGAtKt/85EOlyTGUfNtC/TK+UkvPH2VBdXDxn/hz4HeORAOq33diU6LOX+ieiD5FHsjdY5QTMTsj9BC34jnpF4fHIPaPkfA8n3zmSH9bvnwZzu61s9+NCi8xi7GFvU/9lxp92Rm+cE+yvSrAwgb282yEgr7Jm5xR8D5cnxMLYf7WNEEHl4s4IZ8aJz/Adqwq8aJnQZeqAHwKsRz+jw3+R517Z8TgI5axi9j979xvs5q2YIF9m5T6SIi9+GB7//NHrqY5wbJUQA3m3M2ZKUsfPdzYdKlcP7J3mwzcxYgUJI2Cg/k7tSPn/Pkf6ZImVGflvw4EZFqk2/S3/7iX6/IppwC0Zabg7YG2Um4x34xNYs5CJ0XI8qH4pTc9WDqAeYLM91KpEc3eTHJzCYb6NpbQ8H11y7XIWHAsRr8T49O8YmHNnwhdWtuGN3S5DiZEPRwMVX+dW5QqVbfxCbU/a49BmSSp//9Bv3Mjw8w06VLO/kMiDOW/SUCkx6t7RsOyyX11DyQRrXvhguwrFrKqMMMFws3PzSz8M9zqZWQKcXHHKN3ZioMggh7izegQR2JVs2QhAr0SmWtBT0jwn2B4TTCd5Cd9E/cYnJEK6tNn4CVdOz63oMi0ZAdRX+gYX8Z05xf26zVnGQyECKTvxhJ0gBHI139mSmTXWe3BpUDP0UiDD8MIIQQEI5o4ez+XPgDb087FIdg348c9+l5ePs16NniLDfS1CXO6TVMvMRS/oPB5JvAiYELTNFcN6iwJA9w/irgNfOoEcbVNgk6xRceM3QBqrPoi2o2Ivk6Zc4ZfhyjZ2+K2rXVIn5dK2Veg7bqC9ALprhwcDKa8OLImncoLR/+Unnr5GeAc2KrCjQIx2tCXRDJzg0Y/R/off9ge2S5e4HK6iOx4Ya8AlK3kDVJR82ecZtBSES5VmLGRv3/8vN7m7cBmXgH7NXHPwtw17U6Hn/fSsIpp2qjv9XAx+UZ1joHiGQzg78/fqMszQoq8RS6Y2rwHgcjTFmGZ0m3/Q4AUNF1ELySzZfAw/1kOUZygHqo7nRrL34mYMWx0hryAQqyN0lP8/s4h/DfKspisWKxRezphfLSwz3EPnuVvuB17M4G0BNyyelHyxVJDTIMGaM+ED+0R9/u+pbafIYoLkSFMBoAcUb/VbgKDC7uTAQJRDBk+KQYj+gTbb7gy9Yp9fg6pJJVl9gKDP+flP+2tN9D0PBRBXKYyXdsyKJfcmeIhQ0AGBxn3nansiBYJlEHkAfPG8T4EIYOBT7MnA9JkJTMcUtjWf6Fxc0uiZiYCLqwd0sUD0AA","group-33":"data:image/webp;base64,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","group-34":"data:image/webp;base64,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","group-35":"data:image/webp;base64,UklGRhANAABXRUJQVlA4WAoAAAAQAAAAXwAAXwAAQUxQSKYAAAABgCTAbdxm/v9p3BISALO1h4iYAN5oPd5G0y20myfHKLnGyDlC7nZK9FKmk1JtlOyhbAel7yl/Sw131HFDLefU8yo1nVHXCbW9R32vUeNb1PkStX4f1PtdUPPvgLr/C0I1vgMU412gFu8DpbiEStxCIa6hDvdQhtEqDBfhKmqwWILVCiwXYD0OwzAso3CNwTgE6wjc7Ui0ItWGZAvilyg5RtkneB0BVlA4IEQMAAAwMwCdASpgAGAAPj0YikMiIaEYC42MIAPEtgBkKZx+/99/KL2T6h/S/wV+U/OeFr6+P5P3efNn/E+onzAP1b6TX7geoD9lf2493H/Cfrt7j/2D/V7/AfIB/Qf7J6QHsQegT+yvpo/uX8In9k/437j+1J//81P/B3uAeGP4t9K/gfy65cj0/3F/EfmF7H9+PAC/IP5p/jfy14SgAX5p/SP+B/XORD6pf7n3AP1e/yn5gc2/5x7Av8s/tP+39P3/l/0XoJ+gP+5/l/gJ/l39Z/4n947ZP7Sez02ww0TlK+WwlvCnytHXi2iadXkjYdi4ZRD36WGZB9fR7XjLpTOq9uIrY4liOLVjRBD0NY1/B8Q07SAiZ8LFMMmN8HdQfbRwe6hdODsJKfd/4+ED3/ZCTz/AM5PTaPoVCOplOEpP3eI48T5Esoe+ImH3V0FLFMYqbuwSaFvoxyc6cT0Z4rSevtqWLgW4wb5LpuoZa8jFxVfhu4tNqLMu3nJ6SN53+1NC7pzb8OFVdWwHtvnY+/6Dqgl+OsRexggYrxT4aLlqWHm+MxAAAP7/YBpr/8r5bf/lfmVplFqc9MMEh8LMun9ciJ0c1Kn71SvIfJoUnlT+LaJBAA80OxnWkyr//Qpt+kjWEGl89k2qG/l902+PGgrzNNjhhp4hQu6V4GRKJNHgvufnA0PikkrD1cPfzLZe0v/U6rJHkFm9oBuI//8/Bp7BoegkDIEIPQt65ih/0liGKwcMmP/0btHoH5a4hO/VE+cadWcL4xImjbI1CFEEgxnfv/+/6PH5LqwHq7EWAAD25dR4cBy6Z0YfrlD3OMCN+n10V29UDrbnuQ03KcZKjfPcrpFbv6eN9JQ+rEfRPjcDiOt1+WqAkjzuu3UH7IoDVk8yJlMPAa/9WYOMBwN0z5h+FMFR9ul3Pp2fGb+A1jIAlqHfQ8zof3qOeFazb8a1DV+WRriIGV8cUDWRQorhAtRIFpUjbR+NuEvjESfBaDzxgPV+JieEIfhPmcadGsbcQ/RbXPj7M3zPAG2HaiRjn2PfkccHcPxFn+8lf96rXOKohnL/48ihEhIlHXjFgrlpP8VxEvnfTDP8Oqxv7S0JYoBBhUsyU49/uS6wEaiTfvvCvoos/pgzXCSoCEzWDTapUg63uIe4+WhPpEs+1QwNiKArHA+Dd8ZVn7j6PQHWq/urpYIehDyOlzEET2TaDbO9+o4SiZGBXB7+XxlIFoDBG13p/wolH94tX2X2VCdXozQaMCsa9GW8LnebYUpUrU1MMuL/JlZK5P4WLLhywDb87JmEb9wf/RxeO1FBRa39G4LQEFwzmpQkGOCMskzq0bQGqRFHBiEiaD77bOU04i8j87zZR92g1u87K6kT70RKHjRx+jIgHPglePtJ70uq5QJM2DEmRPXgkYEeP5nBenzA3L80gKgPCz6fhX8FNqb/6JNtefGm1zyaFXUNWQ4vtvTXqXl4TG0oChjfbtxltqTZfhWwIuxGAJdZp2WMsAsDzMmMVYStPRaiCIdAXRhQvKFmpYDpp/RHZwd5FGMFNsHt393lcoTJTCDHxFbfR3ZQ1AyvNl2xm4GkcbCsm7pJpnmtYTj1Yll0Yhc7QJ8nkyyJsay5HMz4P+kruUf8NVDsMoHCAf9eaJynsClGbeguFv17VIfsrBhnQEut/eWG5hDu54NirrP4XJF7IU0ljtciIcLZLpKHi/5XezZn4j/F+S0GZS3MDtigbyWonqc+jyy6FPdtrzmTsld6h9mMdPLMJW908DKeq29If4a21H23jP6d/Y37z3X8Iq70xEHunrEn5yQfnNE5mniSEINr3FWtz9r0qyihMyY2eMc2/PtmbTqE1U+09PL6DGP+21AwCj0b+Ih0pMcOZBbSPFM9iJ6/cYFgq2zkKtWWMLHJYERFMznuX9qxCeyG4NVQk8USU0ne9+bGkpfQwMs2QhMXgxaI5qSJBSaNp3V3vviaOtq//+tWpMzjbejG6evM/fBenN/Vy22mSsuTDDhitp8vmhj1mECBizO1uuFvLs3I+w1js7VQlrj90TX+H1cmj9Vz7JQU638SD+X+SLWy+7ULceU/BvJ7H3N3QLk2G2APcPSEp7y+DsaHuSAnMrLia6y0uQNVirp79uwtbPw1fQWszwkD0D7dD3DpefTjgoeZ2DYcd6obnZ1P0STOC3gsGOM/dfOvuNPXrng3pMY74mhKLeP4NAeqPXXLyA1TMkEypKYfDWxJi+1XZ1WjC7wLb4z3K5ov7CbwqV9nJPvcFEV+yW2Hxy/WR7KGbT35A634qKoUnPeX9ILiz7u6cC48LHEBEfwHn2KvJQ5xbNyVYtWn4JWA9qPriVsB1FrlOkX9mJbOih6SWvXTuUniPdckchQMnxZqFimxHgkP7e774Am+sklh1IpFZGoQNpaDyJkV8IznqVAqox6/ERVoVTOpBftVRzP7kgNjirZfRzALDfIEVkT/+5Q5oi3uP1nby99LbtL0kb0MwjBMdi8RMunZEWKuXK8vzVBCW4kwG0uC49rwW+HkyeFAkSgNjrZtkKr/HLehtsmaA8ctpavk5/H+VflqO5ysqhgg0swzbx5Ps3CdG3jN+Sydh/AdACstrbSUgM00/5ETA/zGE/C1D4hExPhRMbL8l6cEKdedjfWjEziLrkntu0loxgvCiX9hkLZ0EZlgbPBsK6iK+wrVWLAiXPMh3EVZm574yU/vBGV0kh6TQsY6hFcRy38TvVfHk6VAi6NVBMjW63GsxDbMos2tm8oAPoD+ZcF4IOnlqhyhPFNK3lkXrvRo8Fz4abdcrlOr3FkrVS75yYTXhhVTfl/YoVSe18My9YZlm+5Llu5rtVeV4puKuz+jdk88JC8Qpm8I2dth+RJEVpGp6R4VrTl4FZ8PoJM5Jc9enS4WeX/PGMfOHnj8Ziw3iQZJVLdLBvYTmz7Y/YAwF8SL/41mYNReHf3zaF3tbZsRmBZ4PxB1NghFf2P1sQqjxmhY535vTB1FqiGZdtg36r0UvJqfApuwOrzeUh2X5W2j6MBsVs2cqssffnW945FE3VTCx/2DanLYVD9uuBjND82sLnoUtpaf34WoAFx+1jRLNrR6EOkfWSxdpPOwHQpQR2E9TlapsEiria48KzENuuBKj4FJP6Wcy7gWbFZSj1gvAhwIbkOPPVSaRd9jnvFF+FiNYykDEEyyk/vgVbX7nuDHGWyYbfaUTCz84uG1x+tCQn1dMbQ00jMG9lVPiTeE58pmDBP3WpMWIfgUhYUkK10k7v0mMxCCJC2BqJLCYWgfkhQt14gLf/y7U9sZy9DqSfHZYmhBNw2tfYSX+PgY0JVn835Zg9FUEF8bLwFgZ8JS9Mrt/8nHmZ2U2X8DN5L2Gj9ej9mPZ54sUe6TOJmnp0+3iteLZUiq7zZL2E3n+3unbN9y0qYRsXOA1GFWngOBQeUnzmUGWmp/iDUihqDBrr992VXCibcK4eWkmcWmlZX/UANCiqT9bvX/PnSGrq1PPgob8rTObKbjD+MAI2jF87k/dcb4/b4CLOQyFf3/JWfpqbYXCvoJlNF+3LpkRu82tkyPR344/bb1wKOqKIbX8c8UGpGxysbMox1G03TBb9C8dyEPAD3FJI3rSlrgFUnaP+Hd5DU+RuNljJabw/QKN+WCOx2hMh+FdnCHnupoJJfaaXzCGaKakZDrVAXk3iSJ7zlf2r2OaxqgkSiOZuiqsRg2x8yucdfAERbmb9F6uOmmZVRlc6z2XpapLyR9AoXVHfRsEXJI9VkXUehuBtwjfMHm08tIzL5/Y7NRsMy4kw5dyZLAlE3T7AfPQN5E7B0wBRRSMNkKZr4Kw35vFilgHRG+Q7gXLGdSgxzAGz1wf2t3d9DCa/jGRKfkYnLcI8wrktu/WhgK1BhkXTq/VkHrMi6RMNdXmC02FLATfJ7y83i0NJtiIGtChM5xibLdQL3kTZ7M51WxFwkhO2Bgdh778sZdcfTF3nplSMuMocV3XqjJikl0bKdsjr5u53Y2rShYy+Dlots4N6gYvHHOI4CnM7HuV3/NyRXedfmOQqVUu6bAe6kkJUALO3P4Mk6H7la9nKuJXxJEm1LQGDcJPxn9xJBQyjSCGaNL+yZsZD+imw8D8rYWV4FNXYuqn3bu+1Dai/knv4JzKL0GLKP7WALT2eNFld6pgEE1s+vQwXCcucT1zJgV7GgAAA==","group-36":"data:image/webp;base64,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","group-37":"data:image/webp;base64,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","group-38":"data:image/webp;base64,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","group-39":"data:image/webp;base64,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","group-40":"data:image/webp;base64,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","group-41":"data:image/webp;base64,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","group-42":"data:image/webp;base64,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","group-43":"data:image/webp;base64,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","group-44":"data:image/webp;base64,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","group-45":"data:image/webp;base64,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","group-46":"data:image/webp;base64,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","group-47":"data:image/webp;base64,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","group-48":"data:image/webp;base64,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"}

    /**
     * Role avatar from the shipped portrait/group set; falls back to initials.
     * @param {{ kind?: 'expert' | 'group', icon?: string, name?: string, direction?: string, size?: number }} props
     */
    function RoleIcon({ kind = 'expert', icon, name = '', direction = '', size = 36 }) {
      const ids = kind === 'group' ? GROUP_ICON_IDS : EXPERT_ICON_IDS
      if (typeof icon === 'string' && ids.includes(icon)) {
        return h(
          'span',
          {
            className: 'dx-role-visual',
            style: { width: `${size}px`, height: `${size}px`, borderRadius: '50%' },
            'aria-hidden': 'true',
          },
          h('img', {
            src: ICON_DATA[icon],
            alt: '',
            width: size,
            height: size,
            loading: 'lazy',
            decoding: 'async',
            draggable: false,
          }),
        )
      }
      return h(
        'span',
        {
          className: `dx-avatar dx-tone-${toneOf(direction)}`,
          style: { width: `${size}px`, height: `${size}px`, borderRadius: '50%' },
          'aria-hidden': 'true',
        },
        initials(name),
      )
    }

    function IconPicker({ kind, value, onChange, t, gender = '' }) {
      const ids = kind === 'group' ? GROUP_ICON_IDS : faceIdsForGender(gender)
      return h(
        'div',
        {
          className: 'dx-icon-picker',
          role: 'group',
          'aria-label': kind === 'group' ? t('form.groupIcon') : t('form.expertIcon'),
        },
        ids.map((id, index) =>
          h(
            'button',
            {
              key: id,
              type: 'button',
              className: 'dx-icon-choice',
              'data-selected': value === id ? 'true' : 'false',
              'aria-pressed': value === id,
              'aria-label': `${t('form.iconOption')} ${index + 1}`,
              title: `${t('form.iconOption')} ${index + 1}`,
              onClick: () => { onChange(id) },
            },
            h(RoleIcon, { kind, icon: id, size: 34 }),
          ),
        ),
      )
    }

    /** Create the bridge client bound to the current page origin and mount. */
    function createApi() {
      const endpoint = new URL(RPC_PATH, document.baseURI).toString()
      return {
        /**
         * @param {string} op
         * @param {unknown} [payload]
         * @returns {Promise<any>}
         */
        async call(op, payload) {
          let response
          try {
            response = await fetch(endpoint, {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/json', accept: 'application/json' },
              body: JSON.stringify({ op, payload }),
            })
          } catch {
            throw new Error('Нет связи с DSH. Проверьте, что приложение запущено, и повторите.')
          }
          let body = null
          try {
            body = await response.json()
          } catch {
            body = null
          }
          if (body === null || typeof body !== 'object') {
            throw new Error(`DSH вернул неожиданный ответ (HTTP ${response.status}).`)
          }
          if (body.ok !== true) {
            const message = typeof body.error?.message === 'string' ? body.error.message : `Ошибка запроса (HTTP ${response.status}).`
            const error = new Error(message)
            error.code = body.error?.code
            throw error
          }
          return body.value
        },
      }
    }

    // ---- role picker in the composer ---------------------------------------

    /**
     * One row of the composer role menu.
     * @param {object} props
     * @param {'expert' | 'group'} props.kind
     * @param {any} props.item
     * @param {boolean} props.selected
     * @param {boolean} props.disabled
     * @param {(kind: 'expert' | 'group', item: any) => void} props.onSelect
     * @param {(key: string, vars?: Record<string, string | number>) => string} props.t
     */
    function RoleMenuItem({ kind, item, selected, disabled, onSelect, t }) {
      return h(
        'button',
        {
          type: 'button',
          className: 'dx-role-item',
          'data-selected': selected ? 'true' : 'false',
          'aria-pressed': selected,
          disabled,
          onClick: () => { onSelect(kind, item) },
        },
        h(RoleIcon, { kind, icon: item.icon, name: item.name, direction: item.direction, size: 28 }),
        h(
          'span',
          { className: 'dx-role-item-main' },
          h('span', { className: 'dx-role-item-name' }, item.name),
          h(
            'span',
            { className: 'dx-role-item-meta' },
            kind === 'expert'
              ? (directionLabel(item.direction) || t('direction.unknown'))
              : countLabel(Number(item.memberCount ?? 0), t('count.members')),
          ),
        ),
        selected ? h('span', { className: 'dx-role-check', 'aria-hidden': true }, Glyph('check', 14)) : null,
      )
    }

    /**
     * The popover opened from the composer role button.
     * @param {object} props
     * @param {any} props.view
     * @param {string} props.query
     * @param {(value: string) => void} props.onQuery
     * @param {(kind: 'expert' | 'group', item: any) => void} props.onSelect
     * @param {() => void} props.onClear
     * @param {boolean} props.busy
     * @param {any} props.style
     * @param {boolean} props.inline
     * @param {any} props.menuRef
     * @param {any} props.searchRef
     * @param {(key: string, vars?: Record<string, string | number>) => string} props.t
     */
    function RoleMenu({ view, query, onQuery, onSelect, onClear, busy, style, inline, menuRef, searchRef, t }) {
      const experts = Array.isArray(view?.experts) ? view.experts.filter((item) => matches(query, item.name, item.direction)) : []
      const groups = Array.isArray(view?.groups) ? view.groups.filter((item) => matches(query, item.name)) : []
      const total = (view?.experts?.length ?? 0) + (view?.groups?.length ?? 0)
      const loading = view?.loading === true && view?.experts === null
      const selected = view?.selection ?? null
      const [tab, setTab] = React.useState(selected?.kind === 'group' ? 'group' : 'expert')
      const visibleCount = tab === 'group' ? groups.length : experts.length
      /**
       * Разложить роли по направлениям: внутри меню это единственный способ
       * не потеряться среди сотен экспертов. Направления идут по алфавиту,
       * внутри раздела порядок — по имени.
       * @param {Array<Record<string, any>>} items — уже отфильтрованные роли.
       * @returns {Array<{ title: string, items: Array<Record<string, any>> }>}
       */
      function sectionsOf(items) {
        const ordered = [...items].sort((left, right) => {
          const byDirection = directionLabel(left.direction).localeCompare(directionLabel(right.direction), 'ru')
          return byDirection !== 0 ? byDirection : String(left.name ?? '').localeCompare(String(right.name ?? ''), 'ru')
        })
        const sections = []
        const byKey = new Map()
        for (const item of ordered) {
          const key = directionKey(item.direction)
          let section = byKey.get(key)
          if (section === undefined) {
            section = { title: directionLabel(item.direction) || t('role.noDirection'), items: [] }
            byKey.set(key, section)
            sections.push(section)
          }
          section.items.push(item)
        }
        return sections
      }
      const expertSections = sectionsOf(experts)
      return h(
        'div',
        {
          className: 'dx-role-menu',
          role: 'dialog',
          'aria-label': t('role.menuTitle'),
          'data-inline': inline ? 'true' : 'false',
          style,
          ref: menuRef,
        },
        h(
          'div',
          { className: 'dx-role-menu-head' },
          h('div', { className: 'dx-role-menu-title' }, t('role.menuTitle')),
          h('div', { className: 'dx-role-menu-hint' }, t('role.menuHint')),
        ),
        h(
          'div',
          { className: 'dx-role-menu-search' },
          h(
            'div',
            { className: 'dx-search' },
            Glyph('search', 14),
            h('input', {
              type: 'search',
              value: query,
              placeholder: t('role.search'),
              'aria-label': t('role.search'),
              ref: searchRef,
              onChange: (event) => { onQuery(event.target.value) },
            }),
          ),
        ),
        h(
          'div',
          { className: 'dx-role-tabs', role: 'tablist', 'aria-label': t('role.menuTitle') },
          h(
            'button',
            {
              type: 'button',
              role: 'tab',
              id: 'dx-role-tab-expert',
              'aria-controls': 'dx-role-panel-expert',
              'aria-selected': tab === 'expert',
              'data-active': tab === 'expert' ? 'true' : 'false',
              className: 'dx-role-tab',
              onClick: () => { setTab('expert') },
            },
            t('role.experts'),
            h('span', { className: 'dx-role-tab-count', 'aria-hidden': true }, experts.length),
          ),
          h(
            'button',
            {
              type: 'button',
              role: 'tab',
              id: 'dx-role-tab-group',
              'aria-controls': 'dx-role-panel-group',
              'aria-selected': tab === 'group',
              'data-active': tab === 'group' ? 'true' : 'false',
              className: 'dx-role-tab',
              onClick: () => { setTab('group') },
            },
            t('role.teams'),
            h('span', { className: 'dx-role-tab-count', 'aria-hidden': true }, groups.length),
          ),
        ),
        h(
          'div',
          {
            className: 'dx-role-menu-body',
            id: tab === 'group' ? 'dx-role-panel-group' : 'dx-role-panel-expert',
            role: 'tabpanel',
            'aria-labelledby': tab === 'group' ? 'dx-role-tab-group' : 'dx-role-tab-expert',
          },
          view?.error ? h(Banner, { kind: 'error', t }, t('role.error', { message: view.error })) : null,
          loading ? h('div', { className: 'dx-role-empty' }, t('role.loading')) : null,
          !loading && total === 0
            ? h('div', { className: 'dx-role-empty' }, h('div', null, t('role.empty')), h('div', { className: 'dx-hint' }, t('role.emptyHint')))
            : null,
          !loading && total > 0 && visibleCount === 0
            ? h('div', { className: 'dx-role-empty' }, t('role.noResultsTab'))
            : null,
          h(
            'button',
            {
              type: 'button',
              className: 'dx-role-clear',
              'data-selected': selected === null ? 'true' : 'false',
              disabled: busy,
              onClick: onClear,
            },
            h(
              'span',
              { className: 'dx-role-item-main' },
              h('span', { className: 'dx-role-item-name' }, t('role.clear')),
              h('span', { className: 'dx-role-item-meta' }, t('role.clearHint')),
            ),
            selected === null ? h('span', { className: 'dx-role-check', 'aria-hidden': true }, Glyph('check', 14)) : null,
          ),
          tab === 'expert'
            ? expertSections.flatMap((section) => [
                h(
                  'div',
                  { key: `section:${section.title}`, className: 'dx-role-section', role: 'presentation' },
                  h('span', { className: 'dx-role-section-name' }, section.title),
                  h('span', { className: 'dx-role-section-count', 'aria-hidden': true }, section.items.length),
                ),
                ...section.items.map((item) =>
                  h(RoleMenuItem, {
                    key: `expert:${item.id}`,
                    kind: 'expert',
                    item,
                    selected: selected?.kind === 'expert' && selected.id === item.id,
                    disabled: busy,
                    onSelect,
                    t,
                  }),
                ),
              ])
            : groups.map((item) =>
                h(RoleMenuItem, {
                  key: `group:${item.id}`,
                  kind: 'group',
                  item,
                  selected: selected?.kind === 'group' && selected.id === item.id,
                  disabled: busy,
                  onSelect,
                  t,
                }),
              ),
        ),
      )
    }

    /**
     * Compare two role-selection views without depending on object identity.
     * @param {any} left
     * @param {any} right
     * @returns {boolean}
     */
    function sameRoleSelection(left, right) {
      if (left === null || left === undefined || right === null || right === undefined) return left === right
      return left.kind === right.kind
        && left.id === right.id
        && left.name === right.name
        && left.icon === right.icon
        && left.direction === right.direction
        && left.memberCount === right.memberCount
        && left.team?.id === right.team?.id
        && workerSignature(left.workers) === workerSignature(right.workers)
    }

    /**
     * Stable signature of a live executor list, so the poll notices a new
     * subagent report or a retired one.
     * @param {unknown} workers
     * @returns {string}
     */
    function workerSignature(workers) {
      if (!Array.isArray(workers)) return ''
      return workers
        .map((worker) => [
          worker?.id ?? '',
          worker?.agentId ?? '',
          worker?.agentName ?? '',
          worker?.status ?? '',
          worker?.returnedAt ?? '',
          worker?.note ?? '',
          worker?.artifact ?? '',
        ].join('@'))
        .join('|')
    }

    /**
     * Composer control immediately left of the model selector. Its label is the
     * selected role name, or «Эксперты» while no role is assigned to the session.
     * @param {{ sessionId?: string, api: ReturnType<typeof createApi>, t: (key: string, vars?: Record<string, string | number>) => string }} props
     */
    function ComposerRoleButton({ sessionId, api, t }) {
      const usable = typeof sessionId === 'string' && sessionId !== ''
      const [view, setView] = React.useState({ loading: true, selection: null, experts: null, groups: null, error: null })
      const [open, setOpen] = React.useState(false)
      const [query, setQuery] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [position, setPosition] = React.useState(null)
      const triggerRef = React.useRef(null)
      const menuRef = React.useRef(null)
      const searchRef = React.useRef(null)
      const aliveRef = React.useRef(true)
      const selectionRef = React.useRef(null)

      React.useEffect(() => () => { aliveRef.current = false }, [])

      const refresh = React.useCallback(async () => {
        if (!usable) return
        setView((current) => ({ ...current, loading: true, error: null }))
        try {
          const value = await api.call('role.view', { sessionId })
          if (!aliveRef.current) return
          selectionRef.current = value?.selection ?? null
          rememberPeople(value?.experts)
          setView({
            loading: false,
            selection: value?.selection ?? null,
            experts: Array.isArray(value?.experts) ? value.experts : [],
            groups: Array.isArray(value?.groups) ? value.groups : [],
            error: null,
          })
        } catch (failure) {
          if (!aliveRef.current) return
          setView((current) => ({
            ...current,
            loading: false,
            error: failure instanceof Error ? failure.message : String(failure),
          }))
        }
      }, [api, sessionId, usable])

      React.useEffect(() => { void refresh() }, [refresh])
      React.useEffect(() => catalogBus.subscribe(() => { void refresh() }), [refresh])

      // A tool-driven delegation can switch the role on the Host. Poll the
      // lightweight current-selection endpoint so the composer label follows
      // the new expert without a page reload.
      React.useEffect(() => {
        if (!usable) return undefined
        let alive = true
        const timer = setInterval(async () => {
          if (document.visibilityState === 'hidden') return
          try {
            const value = await api.call('role.current', { sessionId })
            if (!alive) return
            const next = value?.selection ?? null
            if (sameRoleSelection(selectionRef.current, next)) return
            selectionRef.current = next
            setView((current) => ({ ...current, loading: false, selection: next, error: null }))
            catalogBus.bump()
          } catch {
            // The next tick retries; the manual picker stays usable.
          }
        }, 1800)
        return () => {
          alive = false
          clearInterval(timer)
        }
      }, [api, sessionId, usable])

      const place = React.useCallback(() => {
        const button = triggerRef.current
        if (button === null) return
        const rect = button.getBoundingClientRect()
        const width = Math.min(340, window.innerWidth - 16)
        const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
        const spaceAbove = rect.top
        const spaceBelow = window.innerHeight - rect.bottom
        if (spaceAbove >= 260 || spaceAbove >= spaceBelow) {
          setPosition({
            position: 'fixed',
            left,
            width,
            bottom: window.innerHeight - rect.top + 6,
            maxHeight: Math.max(200, Math.min(470, spaceAbove - 14)),
          })
        } else {
          setPosition({
            position: 'fixed',
            left,
            width,
            top: rect.bottom + 6,
            maxHeight: Math.max(200, Math.min(470, spaceBelow - 14)),
          })
        }
      }, [])

      React.useEffect(() => {
        if (!open) return undefined
        place()
        const focusTimer = setTimeout(() => { searchRef.current?.focus() }, 30)
        const onPointer = (event) => {
          if (triggerRef.current?.contains(event.target) === true) return
          if (menuRef.current?.contains(event.target) === true) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          triggerRef.current?.focus()
        }
        const onReflow = () => { setOpen(false) }
        document.addEventListener('mousedown', onPointer, true)
        document.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('resize', onReflow)
        return () => {
          clearTimeout(focusTimer)
          document.removeEventListener('mousedown', onPointer, true)
          document.removeEventListener('keydown', onKeyDown, true)
          window.removeEventListener('resize', onReflow)
        }
      }, [open, place])

      /** Close and put focus back on the trigger after a menu action. */
      function closeAndFocus() {
        setOpen(false)
        setTimeout(() => { triggerRef.current?.focus() }, 0)
      }

      async function commit(kind, item) {
        if (!usable || busy) return
        setBusy(true)
        try {
          const value = await api.call('role.set', { sessionId, kind, id: item.id })
          if (!aliveRef.current) return
          selectionRef.current = value?.selection ?? null
          setView((current) => ({ ...current, selection: value?.selection ?? null, error: null }))
          catalogBus.bump()
          closeAndFocus()
        } catch (failure) {
          if (!aliveRef.current) return
          setView((current) => ({ ...current, error: failure instanceof Error ? failure.message : String(failure) }))
        } finally {
          if (aliveRef.current) setBusy(false)
        }
      }

      async function clear() {
        if (!usable || busy) return
        setBusy(true)
        try {
          await api.call('role.clear', { sessionId })
          if (!aliveRef.current) return
          selectionRef.current = null
          setView((current) => ({ ...current, selection: null, error: null }))
          catalogBus.bump()
          closeAndFocus()
        } catch (failure) {
          if (!aliveRef.current) return
          setView((current) => ({ ...current, error: failure instanceof Error ? failure.message : String(failure) }))
        } finally {
          if (aliveRef.current) setBusy(false)
        }
      }

      const selection = view.selection
      const label = selection === null || selection === undefined ? t('role.button') : selection.name
      const isSelected = selection !== null && selection !== undefined
      const style = position ?? (createPortal === null ? undefined : { position: 'fixed', left: 8, bottom: 64, width: 340 })
      const menu = open
        ? h(RoleMenu, {
            view,
            query,
            onQuery: setQuery,
            onSelect: (kind, item) => { void commit(kind, item) },
            onClear: () => { void clear() },
            busy,
            style,
            inline: createPortal === null,
            menuRef,
            searchRef,
            t,
          })
        : null

      return h(
        'span',
        { className: 'dx-role-host' },
        h(
          'button',
          {
            type: 'button',
            ref: triggerRef,
            className: 'dx-role-trigger',
            'data-selected': isSelected ? 'true' : 'false',
            'data-default': isSelected ? 'false' : 'true',
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            'aria-label': isSelected ? t('role.selectedAria', { name: label }) : t('role.openAria'),
            title: isSelected ? label : t('role.openAria'),
            disabled: !usable,
            onClick: () => {
              if (!open) {
                setQuery('')
                void refresh()
                place()
              }
              setOpen((value) => !value)
            },
          },
          isSelected
            ? h(RoleIcon, { kind: selection.kind, icon: selection.icon, name: label, size: 18, shape: 'circle' })
            : Glyph('users', 14),
          h('span', { className: 'dx-role-label' }, label),
          h('span', { className: 'dx-role-chevron' }, Glyph('chevron', 12)),
        ),
        open && createPortal !== null ? createPortal(menu, document.body) : menu,
      )
    }


    /**
     * Turn a stored task note into one readable line: drop a leading ЗАДАЧА/TASK
     * label, collapse whitespace, cut at a sentence end so no word is sliced.
     * @param {unknown} value
     * @returns {string}
     */
    /**
     * Human status for a returned piece.
     * @param {(key: string, vars?: Record<string, string | number>) => string} t
     * @param {unknown} status
     * @param {unknown} [gender]
     * @returns {string}
     */
    function statusLabel(t, status, gender = '') {
      const raw = typeof status === 'string' && status !== '' ? status : 'completed'
      if (raw === 'completed') {
        if (gender === 'female') return t('tool.finishedFemale')
        if (gender === 'male') return t('tool.finishedMale')
        return t('tool.finished')
      }
      const known = {
        aborted: 'tool.statusAborted',
        error: 'tool.statusError',
        'max-tokens': 'tool.statusTokens',
        refusal: 'tool.statusRefusal',
      }
      return t(known[raw] ?? 'tool.statusUnknown', { status: raw })
    }

    /**
     * Tone of a returned piece, so a failure never reads like success.
     * @param {unknown} status
     * @returns {'done' | 'warn' | 'error'}
     */
    function statusTone(status) {
      if (status === 'completed' || status === undefined) return 'done'
      if (status === 'aborted' || status === 'max-tokens') return 'warn'
      return 'error'
    }

    function taskLine(value) {
      const flat = String(value ?? '')
        .replace(/\r\n/gu, '\n')
        .split('\n')[0]
        .replace(/^\s*(ЗАДАЧА|TASK)\s*:\s*/iu, '')
        .replace(/\s*\((?:[A-Za-z]:\\|\/)[^)]*\)\s*/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim()
      if (flat.length <= 220) return flat
      const cut = flat.slice(0, 220)
      const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '), cut.lastIndexOf(', '))
      return stop > 80 ? cut.slice(0, stop).trimEnd() + '…' : cut.trimEnd() + '…'
    }

    /** Short display name: the person before the em dash, not the whole role. */
    function shortRoleName(value) {
      const raw = String(value ?? '').trim()
      const person = raw.split(' — ')[0].trim()
      return person === '' ? raw : person
    }

    /** One compact line for a toast: what was done, or the final result. */
    function toastSummary(worker, finished) {
      const artifact = typeof worker.artifact === 'string' ? worker.artifact.trim() : ''
      const lines = artifact.split(/\r?\n/u).map((line) => line.trim()).filter((line) => line !== '')
      const preferred = finished
        ? ['результат:', 'сделано:', 'проверено:']
        : ['сделано:', 'дальше:', 'статус:']
      let line = ''
      for (const prefix of preferred) {
        const found = lines.find((entry) => entry.toLocaleLowerCase('ru').startsWith(prefix))
        if (found !== undefined) {
          line = found
          break
        }
      }
      if (line === '') line = lines[0] ?? (typeof worker.note === 'string' ? taskLine(worker.note) : '')
      return line.replace(/^(результат|сделано|дальше|статус|проверено|осталось)\s*:\s*/iu, '').trim()
    }

    /**
     * One piece of work in the conversation: who handed it over, who took it,
     * and what the piece is. All three read at a glance — the assigner and the
     * executor carry their portraits, and the task sits in a quote under them.
     * @param {{ worker: Record<string, any>, t: (key: string, vars?: Record<string, string | number>) => string, assigner?: Record<string, any> | null, returned?: boolean }} input
     */
    function ExecRow({ worker, t, assigner = null, returned = false }) {
      usePeopleVersion()
      const name = String(worker.name ?? '')
      const gender = typeof worker.gender === 'string' ? worker.gender : ''
      const childId = typeof worker.agentId === 'string' && worker.agentId !== '' ? worker.agentId : ''
      const tone = returned ? statusTone(worker.status) : 'busy'
      // The card carries the assigner as a catalog row; older payloads only kept
      // the name on the worker, so the portrait is resolved from the people the
      // role picker has already loaded.
      const named = assigner !== null && typeof assigner === 'object' ? String(assigner.name ?? '') : ''
      const handover = named !== ''
        ? named
        : (typeof worker.assignedBy === 'string' ? worker.assignedBy : '')
      const from = handover !== '' && handover !== name ? handover : ''
      const known = from === '' ? null : personFor(from)
      const fromIcon = from === '' ? '' : (named !== '' ? String(assigner.icon ?? '') : String(known?.icon ?? ''))
      const fromDirection = from === '' ? '' : (named !== '' ? String(assigner.direction ?? '') : String(known?.direction ?? ''))
      const note = typeof worker.note === 'string' ? taskLine(worker.note) : ''
      const artifact = typeof worker.artifact === 'string' ? worker.artifact.trim() : ''
      const agentLabel = typeof worker.agentName === 'string' && worker.agentName !== ''
        ? worker.agentName
        : childId === ''
          ? ''
          : childId.slice(0, 8)
      const hereLabel = gender === 'female'
        ? t('tool.hereFemale')
        : gender === 'male'
          ? t('tool.hereMale')
          : t('tool.here')
      const meta = agentLabel === ''
        ? (returned ? '' : hereLabel)
        : `${t('tool.subagent')} · ${agentLabel}`
      return h(
        'div',
        { className: 'dx-exec-item', 'data-tone': tone },
        h(
          'div',
          { className: 'dx-exec-row' },
          from === '' || fromIcon === ''
            ? null
            : h(RoleIcon, { kind: 'expert', icon: fromIcon, name: from, direction: fromDirection, size: 20 }),
          from === '' ? null : h('span', { className: 'dx-exec-from' }, from),
          from === '' ? null : h('span', { className: 'dx-exec-arrow', 'aria-hidden': 'true' }, '→'),
          h(RoleIcon, {
            kind: 'expert',
            icon: worker.icon,
            name,
            direction: typeof worker.direction === 'string' ? worker.direction : '',
            size: 20,
          }),
          childId === ''
            ? h('span', { className: 'dx-exec-name' }, name)
            : h('button', { type: 'button', className: 'dx-exec-link', title: t('tool.openChild'), onClick: () => { openChild(childId) } }, name),
          returned
            ? h('span', { className: 'dx-exec-status', 'data-tone': tone }, statusLabel(t, worker.status, gender))
            : h('span', { className: 'dx-exec-status', 'data-tone': 'busy' }, t('tool.inProgress')),
          meta === '' ? null : h('span', { className: 'dx-exec-meta' }, meta),
        ),
        note === ''
          ? null
          : h(
              'div',
              { className: 'dx-exec-task' },
              h('span', { className: 'dx-exec-task-label' }, t('tool.task')),
              h('span', { className: 'dx-exec-task-text' }, note),
            ),
        artifact === ''
          ? null
          : h(
              'div',
              { className: 'dx-exec-artifact', 'data-kind': returned ? 'result' : 'progress' },
              h('span', { className: 'dx-exec-task-label' }, returned ? t('tool.result') : t('tool.checkpoint')),
              h('pre', { className: 'dx-exec-artifact-text' }, artifact),
            ),
      )
    }

    /**
     * Open the conversation of a summoned child. The workspace service owns
     * navigation, so the card never guesses a route.
     * @param {unknown} sessionId
     */
    function openChild(sessionId) {
      if (typeof sessionId !== 'string' || sessionId === '') return
      try {
        const workspace = clientCtx?.get?.('uiWorkspace')
        if (workspace !== undefined && workspace !== null && typeof workspace.openSession === 'function') {
          workspace.openSession(sessionId)
        }
      } catch {
        // Navigation is a convenience: a refused jump must not break the card.
      }
    }

    /** Client root context, captured in apply, for navigation from a card. */
    let clientCtx = null

    // ---- executor cards inside the chat ------------------------------------

    /**
     * Read the experts call out of the render props the shell passes. The call
     * arguments and the settled JSON payload are nested somewhere under the
     * chat node's block/result fields, so the walk looks for any object with an
     * `action` and any JSON result with `ok` instead of guessing one shape.
     * @param {Record<string, any>} props
     * @returns {{ action: string, args: Record<string, any> | null, data: Record<string, any> | null, running: boolean }}
     */
    function readExpertsCall(props) {
      const seen = new Set()
      let args = null
      let data = null
      const visit = (node, depth) => {
        if (node === null || node === undefined || depth > 7) return
        if (typeof node === 'string') {
          const text = node.trim()
          if (text.length > 2 && (text.startsWith('{') || text.startsWith('['))) {
            try { visit(JSON.parse(text), depth + 1) } catch { /* ordinary text */ }
          }
          return
        }
        if (typeof node !== 'object') return
        if (seen.has(node)) return
        seen.add(node)
        if (Array.isArray(node)) {
          for (const item of node) visit(item, depth + 1)
          return
        }
        if (args === null && typeof node.action === 'string' && (node.done !== undefined || node.agent !== undefined || node.task !== undefined || node.id !== undefined || node.lead !== undefined || node.artifact !== undefined)) {
          args = node
        }
        if (data === null && typeof node.ok === 'boolean') data = node
        // Walk every own field: the shell nests the call arguments and the
        // result text under names that differ between tool stages, and the
        // payload itself is a JSON string inside a text block.
        for (const key of Object.keys(node)) {
          const value = node[key]
          if (value === undefined || value === node) continue
          if (typeof value === 'string') {
            const text = value.trim()
            if (text.length > 2 && (text.startsWith('{') || text.startsWith('['))) {
              try { visit(JSON.parse(text), depth + 1) } catch { /* ordinary text */ }
            }
            continue
          }
          if (typeof value === 'object') visit(value, depth + 1)
        }
      }
      visit(props, 0)
      const phase = typeof props?.phase === 'string' ? props.phase : ''
      const block = props?.block
      const running = phase === 'preparing' || phase === 'start'
      return { action: typeof args?.action === 'string' ? args.action : '', args, data, running, block }
    }

    /**
     * Compact attribution card rendered inside an `experts` tool call in the
     * conversation: who took the work, and in which subagent it runs.
     * @param {{ props: Record<string, any>, t: (key: string, vars?: Record<string, string | number>) => string }} input
     */
    function ExpertsToolCard({ props, t }) {
      const { action: startAction, args, data, running } = readExpertsCall(props)
      // The result phase carries only the settled payload, so the action also
      // travels inside it.
      const action = startAction !== '' ? startAction : (typeof data?.action === 'string' ? data.action : '')
      if (action !== 'work' && action !== 'assign' && action !== 'delegate' && action !== 'summon') return null
      if (running) return h('div', { className: 'dx-exec dx-exec-wait' }, t('tool.working'))
      if (data === null || data.ok !== true) return null

      if (action === 'summon') {
        const started = Array.isArray(data.started) ? data.started : []
        const failed = Array.isArray(data.failed) ? data.failed : []
        if (started.length === 0 && failed.length === 0) return null
        return h(
          'div',
          { className: 'dx-exec' },
          started
            .map((worker) =>
              h(ExecRow, {
                key: `summon:${worker.childId}`,
                worker,
                t,
                assigner: data.assigner ?? null,
              }),
            )
            .concat(failed.map((entry) =>
              h(
                'div',
                { className: 'dx-exec-item', key: `failed:${entry.id}` },
                h(
                  'div',
                  { className: 'dx-exec-row' },
                  h('span', { className: 'dx-exec-name' }, String(entry.id)),
                  h('span', { className: 'dx-exec-meta' }, t('tool.notStarted')),
                ),
                h('span', { className: 'dx-exec-note' }, String(entry.message ?? '')),
              ),
            )),
        )
      }

      if (action === 'work') {
        const rows = []
        if (Array.isArray(data.retiredWorkers)) {
          for (const worker of data.retiredWorkers) {
            rows.push(h(ExecRow, { key: `done:${worker.agentName ?? ''}:${worker.id}`, worker, t, returned: true, assigner: data.assigner ?? null }))
          }
        } else {
          let reported = Array.isArray(data.reportedWorkers) ? data.reportedWorkers : null
          if (reported === null) {
            // Old payloads carried the whole active snapshot; show only the
            // worker addressed by this particular call.
            const all = Array.isArray(data.workers) ? data.workers : []
            if (args?.lead === true) reported = all.filter((worker) => worker.lead === true)
            else if (typeof args?.agent === 'string' && args.agent !== '') reported = all.filter((worker) => worker.agentName === args.agent)
            else if (typeof args?.id === 'string' && args.id !== '') reported = all.filter((worker) => worker.id === args.id && !worker.agentId && !worker.agentName).slice(0, 1)
            else reported = []
          }
          for (const [index, worker] of reported.entries()) {
            const returned = typeof worker.status === 'string'
            rows.push(h(ExecRow, {
              key: `${returned ? 'returned' : 'work'}:${index}:${worker.agentId ?? ''}:${worker.id}:${worker.since ?? ''}`,
              worker,
              t,
              returned,
              assigner: data.assigner ?? null,
            }))
          }
        }
        if (rows.length === 0) return null
        return h(
          'div',
          { className: 'dx-exec' },
          rows,
        )
      }

      const selection = data.selection
      if (selection === null || selection === undefined || typeof selection !== 'object') return null
      const team = selection.kind === 'expert' ? selection.team ?? null : null
      return h(
        'div',
        { className: 'dx-exec' },
        h(
          'div',
          { className: 'dx-exec-row' },
          selection.kind === 'group'
            ? h(RoleIcon, { kind: 'group', icon: selection.icon, name: selection.name, size: 18 })
            : h(RoleIcon, {
                kind: 'expert',
                icon: selection.icon,
                name: selection.name,
                direction: selection.direction ?? '',
                size: 18,
              }),
          h('span', { className: 'dx-exec-name' }, selection.name),
          h(
            'span',
            { className: 'dx-exec-meta' },
            selection.kind === 'group'
              ? t('tool.team')
              : team === null
                ? t('tool.works')
                : `${t('tool.team')} · ${team.name}`,
          ),
        ),
      )
    }

    /**
     * Transient notifications for executor events. Nothing is rendered in the
     * composer layout: toasts are portalled to document.body and disappear by
     * themselves. The tool cards in the conversation remain the persistent
     * history of who worked; this only informs in time when a helper finishes
     * or publishes a new intermediate result.
     * @param {{ sessionId?: string, api: ReturnType<typeof createApi>, t: (key: string, vars?: Record<string, string | number>) => string }} props
     */
    function ExecutorsToast({ sessionId, api, t }) {
      const usable = typeof sessionId === 'string' && sessionId !== ''
      const [toasts, setToasts] = React.useState([])
      const previousRef = React.useRef(new Map())
      const initializedRef = React.useRef(false)
      const seqRef = React.useRef(0)
      const timersRef = React.useRef(new Map())

      const dismiss = React.useCallback((id) => {
        setToasts((current) => current.filter((toast) => toast.id !== id))
        const timer = timersRef.current.get(id)
        if (timer !== undefined) {
          clearTimeout(timer)
          timersRef.current.delete(id)
        }
      }, [])

      React.useEffect(() => {
        // A different session has its own executor history; drop old toasts.
        previousRef.current = new Map()
        initializedRef.current = false
        setToasts([])
        for (const timer of timersRef.current.values()) clearTimeout(timer)
        timersRef.current.clear()
        if (!usable) return undefined
        let alive = true
        let timer = null

        const announce = (event) => {
          const worker = event.worker
          const id = `${Date.now()}-${seqRef.current++}`
          setToasts((current) => [...current.slice(-2), { id, ...event }])
          const ttl = event.kind === 'checkpoint' ? 6000 : 5000
          const handle = setTimeout(() => {
            setToasts((current) => current.filter((toast) => toast.id !== id))
            timersRef.current.delete(id)
          }, ttl)
          timersRef.current.set(id, handle)
        }

        const poll = async () => {
          try {
            const value = await api.call('role.current', { sessionId })
            if (!alive) return
            const workers = Array.isArray(value?.selection?.workers) ? value.selection.workers : []
            const previous = previousRef.current
            const next = new Map()
            const events = []
            for (const worker of workers) {
              const key = `${worker.agentId ?? worker.id ?? ''}:${worker.since ?? ''}`
              const returned = typeof worker.status === 'string'
              const old = previous.get(key)
              next.set(key, { returned, artifact: typeof worker.artifact === 'string' ? worker.artifact : '' })
              if (!initializedRef.current) continue
              if (returned && (old === undefined || !old.returned)) {
                events.push({ kind: 'finished', worker })
              } else if (!returned && old !== undefined && typeof worker.artifact === 'string' && worker.artifact.trim() !== '' && worker.artifact !== old.artifact) {
                events.push({ kind: 'checkpoint', worker })
              }
            }
            previousRef.current = next
            initializedRef.current = true
            for (const event of events) announce(event)
          } catch {
            // The next tick retries; notifications must never disturb the page.
          }
        }
        void poll()
        timer = setInterval(() => {
          if (document.visibilityState !== 'hidden') void poll()
        }, 700)
        return () => {
          alive = false
          clearInterval(timer)
          for (const handle of timersRef.current.values()) clearTimeout(handle)
          timersRef.current.clear()
        }
      }, [api, sessionId, usable])

      if (toasts.length === 0 || createPortal === null) return null
      const content = h(
        'div',
        { className: 'dx-toasts', role: 'region', 'aria-label': t('toast.region'), 'aria-live': 'polite' },
        toasts.map((toast) => {
          const worker = toast.worker
          const finished = toast.kind === 'finished'
          const tone = finished ? statusTone(worker.status) : 'info'
          const gender = typeof worker.gender === 'string' ? worker.gender : ''
          const note = typeof worker.note === 'string' ? taskLine(worker.note) : ''
          const artifact = typeof worker.artifact === 'string' ? worker.artifact.trim() : ''
          const title = finished
            ? `${shortRoleName(worker.name)} — ${statusLabel(t, worker.status, gender)}`
            : `${t('toast.checkpoint')} · ${shortRoleName(worker.name)}`
          const summary = toastSummary(worker, finished)
          return h(
            'div',
            {
              className: 'dx-toast',
              key: toast.id,
              'data-kind': toast.kind,
              'data-tone': tone,
              title: [String(worker.name ?? ''), note, artifact].filter((part) => part !== '').join('\n\n'),
            },
            h(RoleIcon, {
              kind: 'expert',
              icon: worker.icon,
              name: worker.name,
              direction: typeof worker.direction === 'string' ? worker.direction : '',
              size: 16,
            }),
            h(
              'div',
              { className: 'dx-toast-body' },
              h('div', { className: 'dx-toast-title' }, title),
              summary === '' ? null : h('div', { className: 'dx-toast-summary' }, summary),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dx-toast-close',
                'aria-label': t('toast.close'),
                onClick: () => dismiss(toast.id),
              },
              '×',
            ),
          )
        }),
      )
      return createPortal(content, document.body)
    }

    // ---- settings page: which roles are offered -----------------------------

    /**
     * Toggle used by the settings page. `role="switch"` keeps the host's
     * expected semantics without importing a Client package.
     * @param {{ checked: boolean, disabled?: boolean, label: string, onChange: (next: boolean) => void }} props
     */
    function SettingsSwitch({ checked, disabled, label, onChange }) {
      return h(
        'button',
        {
          type: 'button',
          className: 'dx-switch',
          role: 'switch',
          'aria-checked': checked,
          'aria-label': label,
          title: label,
          disabled,
          onClick: () => { onChange(!checked) },
        },
        h('span', { className: 'dx-switch-thumb', 'aria-hidden': true }),
      )
    }

    /**
     * Settings → Experts: enable or disable catalog roles for the composer.
     * @param {{ t: (key: string, vars?: Record<string, string | number>) => string, api: ReturnType<typeof createApi>, close?: () => void, openCatalog?: () => void }} props
     */
    function SettingsRolesPage({ t, api, openCatalog }) {
      const [state, setState] = React.useState({ status: 'loading', data: null, error: null })
      const [query, setQuery] = React.useState('')
      const [tab, setTab] = React.useState('experts')
      const [busyId, setBusyId] = React.useState(null)
      const [notice, setNotice] = React.useState(null)

      const load = React.useCallback(async () => {
        setState((current) => ({ ...current, status: current.data === null ? 'loading' : current.status, error: null }))
        try {
          const data = await api.call('state')
          setState({ status: 'ready', data, error: null })
        } catch (failure) {
          setState({ status: 'error', data: null, error: failure instanceof Error ? failure.message : String(failure) })
        }
      }, [api])

      React.useEffect(() => { void load() }, [load])

      function switchTab(next) {
        setTab(next)
        setQuery('')
      }

      async function toggle(kind, entry) {
        if (busyId !== null) return
        setBusyId(entry.id)
        setNotice(null)
        try {
          const data = await api.call('selectable.set', {
            kind,
            id: entry.id,
            enabled: entry.enabled === false,
          })
          setState({ status: 'ready', data, error: null })
          catalogBus.bump()
        } catch (failure) {
          setNotice({ kind: 'error', text: t('settings.error', { message: failure instanceof Error ? failure.message : String(failure) }) })
        } finally {
          setBusyId(null)
        }
      }

      async function toggleGlobalMemory(enabled) {
        if (busyId !== null) return
        setBusyId('global:memory')
        setNotice(null)
        try {
          const data = await api.call('memory.global.set', { enabled })
          setState({ status: 'ready', data, error: null })
          catalogBus.bump()
        } catch (failure) {
          setNotice({ kind: 'error', text: t('settings.error', { message: failure instanceof Error ? failure.message : String(failure) }) })
        } finally {
          setBusyId(null)
        }
      }

      const data = state.data
      const experts = Array.isArray(data?.experts) ? data.experts : []
      const groups = Array.isArray(data?.groups) ? data.groups : []
      const visibleExperts = experts.filter((entry) => matches(query, entry.name, entry.direction, entry.description))
      const visibleGroups = groups.filter((entry) => matches(query, entry.name, entry.description))
      const expertsEnabled = experts.filter((entry) => entry.enabled !== false).length
      const groupsEnabled = groups.filter((entry) => entry.enabled !== false).length

      /** @param {'expert' | 'group'} kind @param {any} entry */
      function row(kind, entry) {
        const enabled = entry.enabled !== false
        const meta = kind === 'expert'
          ? (directionLabel(entry.direction) || t('direction.unknown'))
          : countLabel(Array.isArray(entry.expertIds) ? entry.expertIds.length : 0, t('count.members'))
        return h(
          'div',
          { key: `${kind}:${entry.id}`, className: 'dx-settings-row', 'data-disabled': enabled ? 'false' : 'true' },
          h(RoleIcon, { kind, icon: entry.icon, name: entry.name, direction: entry.direction, size: 36 }),
          h(
            'span',
            { className: 'dx-settings-row-main' },
            h('span', { className: 'dx-settings-row-name', title: entry.name }, entry.name),
            h('span', { className: 'dx-settings-row-meta' }, meta),
          ),
          enabled ? null : h('span', { className: 'dx-tag dx-tag-muted' }, t(kind === 'expert' ? 'settings.hidden' : 'settings.hiddenGroup')),
          h(SettingsSwitch, {
            checked: enabled,
            disabled: busyId === entry.id,
            label: t('settings.toggleAria', { name: entry.name }),
            onChange: () => { void toggle(kind, entry) },
          }),
        )
      }

      let body = null
      if (state.status === 'loading' && data === null) {
        body = h('div', { className: 'dx-settings-loading' }, h('span', { className: 'dx-spinner' }), t('settings.loading'))
      } else if (state.status === 'error' && data === null) {
        body = h(
          React.Fragment,
          null,
          h(Banner, { kind: 'error', t }, state.error ?? t('error.connection')),
          h('div', { className: 'dx-empty-actions' }, h('button', { type: 'button', className: 'dx-btn dx-btn-secondary', onClick: () => { void load() } }, t('action.retry'))),
        )
      } else {
        body = h(
          React.Fragment,
          null,
          notice === null ? null : h(Banner, { kind: notice.kind, t, onDismiss: () => { setNotice(null) } }, notice.text),
          h(
            'div',
            { className: 'dx-memory-global' },
            h(
              'div',
              { className: 'dx-memory-global-main' },
              h('div', { className: 'dx-memory-global-title' }, t('settings.memoryGlobal')),
              h('div', { className: 'dx-memory-global-hint' }, t('settings.memoryGlobalHint')),
            ),
            h(SettingsSwitch, {
              checked: data.memoryEnabled !== false,
              disabled: busyId === 'global:memory',
              label: t('settings.memoryGlobalAria'),
              onChange: (next) => { void toggleGlobalMemory(next) },
            }),
          ),
          h(
            'div',
            { className: 'dx-settings-toolbar' },
            h(
              'div',
              { className: 'dx-search', role: 'search' },
              Glyph('search', 14),
              h('input', {
                type: 'search',
                value: query,
                placeholder: t('settings.search'),
                'aria-label': t('settings.search'),
                onChange: (event) => { setQuery(event.target.value) },
              }),
            ),
          ),
          h(
            'div',
            { className: 'dx-tabs', role: 'tablist', 'aria-label': t('settings.title') },
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                id: 'dx-settings-tab-experts',
                className: 'dx-tab',
                'data-active': tab === 'experts' ? 'true' : 'false',
                'aria-selected': tab === 'experts',
                'aria-controls': 'dx-settings-tabpanel',
                onClick: () => { switchTab('experts') },
              },
              t('tab.experts'),
              h('span', { className: 'dx-tab-count' }, experts.length),
            ),
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                id: 'dx-settings-tab-groups',
                className: 'dx-tab',
                'data-active': tab === 'groups' ? 'true' : 'false',
                'aria-selected': tab === 'groups',
                'aria-controls': 'dx-settings-tabpanel',
                onClick: () => { switchTab('groups') },
              },
              t('tab.groups'),
              h('span', { className: 'dx-tab-count' }, groups.length),
            ),
          ),
          h(
            'div',
            {
              className: 'dx-settings-group',
              role: 'tabpanel',
              id: 'dx-settings-tabpanel',
              'aria-labelledby': tab === 'experts' ? 'dx-settings-tab-experts' : 'dx-settings-tab-groups',
            },
            h(
              'div',
              { className: 'dx-settings-group-head' },
              Glyph('users', 14),
              t(tab === 'experts' ? 'settings.experts' : 'settings.groups'),
              h(
                'span',
                { className: 'dx-settings-count' },
                t('settings.enabledOf', {
                  enabled: tab === 'experts' ? expertsEnabled : groupsEnabled,
                  total: tab === 'experts' ? experts.length : groups.length,
                }),
              ),
            ),
            tab === 'experts'
              ? (visibleExperts.length === 0
                  ? h('div', { className: 'dx-settings-empty' }, experts.length === 0 ? t('settings.empty') : t('empty.search.body'))
                  : visibleExperts.map((entry) => row('expert', entry)))
              : (visibleGroups.length === 0
                  ? h('div', { className: 'dx-settings-empty' }, groups.length === 0 ? t('settings.empty') : t('empty.search.body'))
                  : visibleGroups.map((entry) => row('group', entry))),
          ),
        )
      }

      return h(
        'div',
        { className: 'dx-settings' },
        h(
          'div',
          { className: 'dx-settings-head' },
          h(
            'div',
            { className: 'dx-settings-head-main' },
            h('h2', { className: 'dx-settings-title' }, t('settings.title')),
            h('p', { className: 'dx-settings-subtitle' }, t('settings.subtitle')),
          ),
          openCatalog === undefined
            ? null
            : h('button', { type: 'button', className: 'dx-btn dx-btn-ghost', onClick: openCatalog }, t('settings.openCatalog')),
        ),
        body,
      )
    }

    // ---- tiny inline glyphs -------------------------------------------------

    /**
     * @param {'plus' | 'search' | 'refresh' | 'sparkle' | 'close' | 'users' | 'chevron' | 'warning' | 'check'} name
     * @param {number} [size]
     */
    function Glyph(name, size = 16) {
      const paths = {
        plus: [['M12 5v14'], ['M5 12h14']],
        search: [['M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z'], ['m15 15 4.5 4.5']],
        refresh: [['M19.5 8.5A8 8 0 1 0 20 12'], ['M19.5 3.5v5h-5']],
        sparkle: [['M12 3.5c.7 4.1 1.6 5 5.7 5.7-4.1.7-5 1.6-5.7 5.7-.7-4.1-1.6-5-5.7-5.7 4.1-.7 5-1.6 5.7-5.7Z'], ['M18.5 15.5c.35 1.9.85 2.4 2.75 2.75-1.9.35-2.4.85-2.75 2.75-.35-1.9-.85-2.4-2.75-2.75 1.9-.35 2.4-.85 2.75-2.75Z']],
        close: [['M6 6l12 12'], ['M18 6 6 18']],
        users: [['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z'], ['M3.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5'], ['M16 4.6a3.2 3.2 0 0 1 0 6.3'], ['M17.5 13.8c2.2.6 3.8 2.6 3.8 5']],
        chevron: [['m8 10 4 4 4-4']],
        warning: [['M12 4 2.8 20h18.4L12 4Z'], ['M12 9.5v4.5'], ['M12 17.2h.01']],
        check: [['m5 12.5 4.5 4.5L19 7.5']],
      }
      const list = paths[name] ?? []
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: false,
          style: { display: 'block', flex: 'none' },
        },
        list.map(([d], index) => h('path', { key: index, d })),
      )
    }

    /** Sidebar glyph. The shell owns the button, label and tooltip. */
    function PanelIcon({ size = 20 }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          'data-dsh-panel-entry': PANEL_ID,
          style: { display: 'block' },
        },
        h('circle', { cx: 12, cy: 7.4, r: 3 }),
        h('path', { d: 'M6.4 19.2c0-3.1 2.5-5.6 5.6-5.6s5.6 2.5 5.6 5.6' }),
        h('circle', { cx: 5.1, cy: 9.2, r: 2, opacity: 0.55 }),
        h('path', { d: 'M2.2 18.4c0-2.1 1.5-3.8 3.4-3.8.6 0 1.2.2 1.7.5', opacity: 0.55 }),
        h('circle', { cx: 18.9, cy: 9.2, r: 2, opacity: 0.55 }),
        h('path', { d: 'M21.8 18.4c0-2.1-1.5-3.8-3.4-3.8-.6 0-1.2.2-1.7.5', opacity: 0.55 }),
      )
    }

    // ---- styles -------------------------------------------------------------

    const CSS = `
.dx-root {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, inherit);
  font-size: 13px;
  overflow: hidden;
}
.dx-scroll { display: flex; flex-direction: column; flex: 1; min-height: 0; padding: 18px 22px 20px; gap: 14px; overflow: hidden; }
.dx-head { display: flex; align-items: flex-start; gap: 16px; flex: none; }
.dx-head-main { min-width: 0; flex: 1; }
.dx-title-row { display: flex; align-items: center; gap: 9px; }
.dx-title-mark { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 9px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary); border: 1px solid var(--dsw-alias-border-l1); }
.dx-title { margin: 0; font-size: 20px; line-height: 26px; font-weight: 700; letter-spacing: -0.01em; }
.dx-subtitle { margin: 4px 0 0 39px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 18px; max-width: 70ch; }
.dx-head-actions { display: flex; align-items: center; gap: 8px; flex: none; padding-top: 2px; }
.dx-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid transparent; font: inherit; font-size: 12.5px; font-weight: 550; cursor: pointer; white-space: nowrap; transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease; }
.dx-btn:disabled { opacity: 0.5; cursor: default; }
.dx-btn:focus-visible, .dx-iconbtn:focus-visible, .dx-tab:focus-visible, .dx-link:focus-visible, .dx-chip:focus-visible, .dx-member-row:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.dx-btn-primary { background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.dx-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
.dx-btn-ghost { background: transparent; color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l2); }
.dx-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dx-btn-secondary { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.dx-btn-secondary:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dx-btn-danger { background: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-label-primary-foreground); }
.dx-btn-danger:hover:not(:disabled) { filter: brightness(0.94); }
.dx-iconbtn { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dx-iconbtn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dx-tabs { display: flex; align-items: flex-end; gap: 2px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex: none; }
.dx-tab { display: inline-flex; align-items: center; gap: 7px; padding: 8px 14px 9px; border: none; border-bottom: 2px solid transparent; border-radius: 8px 8px 0 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; cursor: pointer; }
.dx-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dx-tab[data-active='true'] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-state-business-primary); font-weight: 650; }
.dx-tab-count { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 17px; padding: 0 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600; }
.dx-tab[data-active='true'] .dx-tab-count { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); }
.dx-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: none; }
.dx-search { display: inline-flex; align-items: center; gap: 7px; flex: 0 0 300px; box-sizing: border-box; height: 30px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-specific-input-major); color: var(--dsw-alias-label-tertiary); }
.dx-search:focus-within { border-color: var(--dsw-alias-state-business-primary); }
.dx-search input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; }
.dx-search input::placeholder { color: var(--dsw-alias-label-tertiary); }
.dx-chip { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 11px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11.5px; cursor: pointer; white-space: nowrap; }
.dx-chip:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dx-chip[data-active='true'] { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); font-weight: 600; }
.dx-chip-count { color: inherit; opacity: 0.68; font-size: 10.5px; }
.dx-body { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--dsw-alias-scrollbar-bg-l2) transparent; padding: 2px 2px 4px; }
.dx-body::-webkit-scrollbar { width: 10px; }
.dx-body::-webkit-scrollbar-thumb { background: var(--dsw-alias-scrollbar-bg-l2); border-radius: 10px; border: 3px solid transparent; background-clip: content-box; }
.dx-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(296px, 1fr)); gap: 12px; align-items: stretch; }
.dx-card { display: flex; flex-direction: column; gap: 10px; min-width: 0; padding: 14px 15px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-lg); background: var(--dsw-alias-bg-layer-1); transition: border-color 140ms ease, box-shadow 140ms ease; }
.dx-card:hover { border-color: var(--dsw-alias-border-l2); box-shadow: 0 4px 14px var(--dsw-alias-bg-mask-2); }
.dx-card-head { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
.dx-card-select { margin-left: auto; flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: transparent; color: transparent; cursor: pointer; transition: border-color 120ms ease, background 120ms ease, color 120ms ease; }
.dx-card-select:hover { border-color: var(--dsw-alias-label-tertiary); color: var(--dsw-alias-label-tertiary); }
.dx-card-select[data-checked='true'] { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-label-primary-foreground); }
.dx-card[data-selected='true'] { border-color: var(--dsw-alias-state-business-primary); box-shadow: 0 0 0 1px var(--dsw-alias-state-business-tertiary); }
.dx-selection-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; flex: none; padding: 10px 14px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.dx-selection-count { font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.dx-selection-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-left: auto; }
.dx-avatar { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 36px; height: 36px; border-radius: 11px; background: var(--dx-soft); color: var(--dx-tone); font-size: 12.5px; font-weight: 700; letter-spacing: 0.02em; }
.dx-role-visual { display: inline-flex; align-items: center; justify-content: center; flex: none; overflow: hidden; line-height: 0; background: var(--dsw-alias-bg-layer-2); }
.dx-role-visual img { display: block; width: 100%; height: 100%; object-fit: cover; }
.dx-icon-picker { display: flex; flex-wrap: wrap; gap: 6px; max-height: 136px; overflow-y: auto; padding: 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; background: var(--dsw-alias-bg-layer-2); scrollbar-width: thin; }
.dx-icon-choice { padding: 2px; border: 2px solid transparent; border-radius: 13px; background: transparent; cursor: pointer; line-height: 0; }
.dx-icon-choice:hover { border-color: var(--dsw-alias-border-l2); }
.dx-icon-choice[data-selected='true'] { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }
.dx-icon-choice:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.dx-card-title { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; padding-top: 1px; }
.dx-name { margin: 0; font-size: 13.5px; line-height: 18px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dx-direction { align-self: flex-start; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10.5px; line-height: 17px; font-weight: 600; color: var(--dx-tone); background: var(--dx-soft); border-radius: 999px; padding: 0 8px; }
.dx-description { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; white-space: pre-wrap; overflow-wrap: anywhere; }
.dx-description[data-clamped='true'] { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.dx-description[data-expanded='true'] { max-height: 340px; overflow-y: auto; padding-right: 4px; scrollbar-width: thin; scrollbar-color: var(--dsw-alias-scrollbar-bg-l2) transparent; }
.dx-card-foot { display: flex; align-items: center; gap: 8px; margin-top: auto; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l1); min-height: 26px; }
.dx-card-tags { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; flex: 1; }
.dx-tag { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 7px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-tertiary); font-size: 10px; line-height: 16px; }
.dx-tag-level { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); font-weight: 700; letter-spacing: 0.02em; }
.dx-tag-level[data-level='middle'] { background: var(--dsw-alias-state-success-tertiary); color: var(--dsw-alias-state-success-primary); }
.dx-tag-level[data-level='senior'] { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); }
.dx-tag-level[data-level='tech-lead'] { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-label-primary); }
.dx-tag-level[data-level='team-lead'] { background: var(--dsw-alias-state-success-tertiary); color: var(--dsw-alias-label-primary); }
.dx-tag-new { background: var(--dsw-alias-state-success-tertiary); color: var(--dsw-alias-state-success-primary); font-weight: 650; }
.dx-tag-collab { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.dx-suggestions { display: flex; flex-direction: column; gap: 8px; flex: none; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--dsw-alias-state-business-primary); border-radius: 11px; background: var(--dsw-alias-bg-layer-1); }
.dx-suggestions-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.dx-suggestions-title { margin: 0; font-size: 12px; font-weight: 700; color: var(--dsw-alias-label-primary); }
.dx-suggestions-subtitle { margin: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dx-suggestion { display: flex; align-items: flex-start; gap: 10px; flex-wrap: wrap; padding: 8px 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
.dx-suggestion-main { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; flex: 1 1 260px; min-width: 0; }
.dx-suggestion-name { margin: 0; font-size: 12.5px; line-height: 17px; font-weight: 650; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dx-suggestion-meta { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); }
.dx-suggestion-reason { margin: 0; font-size: 11.5px; line-height: 16px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.dx-suggestion-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 2px; }
.dx-suggestion-details { width: 100%; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dx-suggestion-details summary { cursor: pointer; color: var(--dsw-alias-label-secondary); }
.dx-suggestion-details p { max-height: 140px; overflow: auto; white-space: pre-wrap; }
.dx-suggestion-actions { display: flex; align-items: center; gap: 4px; flex: none; margin-left: auto; }
.dx-card-actions { display: flex; align-items: center; gap: 2px; flex: none; }
.dx-card-switch { display: inline-flex; align-items: center; flex: none; margin-left: 2px; }
.dx-card-switch .dx-switch { width: 30px; height: 16px; }
.dx-card-switch .dx-switch-thumb { width: 12px; height: 12px; }
.dx-card-switch .dx-switch[aria-checked='true'] .dx-switch-thumb { left: 16px; }
.dx-link { border: none; background: transparent; color: var(--dsw-alias-state-business-primary); font: inherit; font-size: 11.5px; cursor: pointer; padding: 3px 6px; border-radius: 6px; white-space: nowrap; }
.dx-link:hover { background: var(--dsw-alias-interactive-bg-hover); text-decoration: underline; }
.dx-link-danger { color: var(--dsw-alias-state-error-primary); }
.dx-link-inline { align-self: flex-start; padding: 0; }
.dx-group-card { gap: 9px; }
.dx-group-card .dx-card-head { align-items: center; }
.dx-group-card .dx-name { white-space: normal; line-height: 18px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dx-group-card .dx-members-summary { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dx-group-summary { margin: 0; color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 15px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dx-stack { display: flex; align-items: center; flex: none; padding-left: 8px; }
.dx-stack .dx-avatar { width: 30px; height: 30px; border-radius: 50%; border: 2px solid var(--dsw-alias-bg-layer-1); margin-left: -8px; font-size: 10.5px; }
.dx-stack-more { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; margin-left: -8px; border-radius: 50%; border: 2px solid var(--dsw-alias-bg-layer-1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 650; }
.dx-members { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
.dx-member { display: flex; align-items: baseline; gap: 7px; padding: 3px 0; border-bottom: 1px dashed var(--dsw-alias-border-l1); font-size: 11.5px; }
.dx-member:last-child { border-bottom: none; }
.dx-member-name { color: var(--dsw-alias-label-primary); font-weight: 550; }
.dx-member-direction { color: var(--dsw-alias-label-tertiary); font-size: 10.5px; }
.dx-members-summary { color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 17px; }
.dx-badge-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dx-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; padding: 52px 20px; color: var(--dsw-alias-label-secondary); }
.dx-empty-icon { display: inline-flex; align-items: center; justify-content: center; width: 46px; height: 46px; border-radius: 14px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-tertiary); margin-bottom: 4px; }
.dx-empty-title { margin: 0; font-size: 14px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.dx-empty-body { margin: 0; font-size: 12px; line-height: 18px; max-width: 46ch; }
.dx-empty-actions { margin-top: 4px; }
.dx-banner { display: flex; align-items: flex-start; gap: 8px; padding: 9px 11px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 9px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 17px; overflow-wrap: anywhere; }
.dx-banner[data-kind='error'] { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); background: var(--dsw-alias-bg-layer-2); }
.dx-banner[data-kind='success'] { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); }
.dx-banner[data-kind='info'] { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }
.dx-banner-text { flex: 1; min-width: 0; }
.dx-notice { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 9px; border: 1px solid transparent; flex: none; font-size: 12px; }
.dx-notice[data-kind='success'] { background: var(--dsw-alias-state-success-tertiary); color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
.dx-notice[data-kind='error'] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.dx-notice-spacer { flex: 1; }
.dx-loading { display: flex; align-items: center; justify-content: center; gap: 9px; padding: 64px 20px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.dx-spinner { width: 15px; height: 15px; border-radius: 50%; border: 2px solid var(--dsw-alias-border-l2); border-top-color: var(--dsw-alias-state-business-primary); animation: dx-spin 850ms linear infinite; flex: none; }
@keyframes dx-spin { to { transform: rotate(360deg); } }
.dx-overlay { position: absolute; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center; padding: 26px; background: var(--dsw-alias-bg-mask-1); }
.dx-dialog { display: flex; flex-direction: column; width: min(620px, 100%); max-height: 100%; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-xl); background: var(--dsw-alias-bg-overlay); box-shadow: 0 18px 48px var(--dsw-alias-bg-mask-3); overflow: hidden; }
.dx-dialog[data-size='confirm'] { width: min(440px, 100%); }
.dx-dialog-head { display: flex; align-items: center; gap: 10px; padding: 15px 16px 12px 20px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex: none; }
.dx-dialog-title { margin: 0; flex: 1; font-size: 15px; line-height: 20px; font-weight: 650; }
.dx-dialog-body { display: flex; flex-direction: column; gap: 13px; padding: 16px 20px; overflow-y: auto; min-height: 0; }
.dx-dialog-body[data-size='confirm'] { padding-top: 14px; }
.dx-dialog-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 12px 20px 16px; border-top: 1px solid var(--dsw-alias-border-l1); flex: none; }
.dx-dialog-foot-start { margin-right: auto; }
.dx-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.dx-label { display: flex; align-items: center; gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 600; }
.dx-label-required { color: var(--dsw-alias-state-error-primary); font-weight: 700; }
.dx-label-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dx-label-row .dx-label { flex: 1; }
.dx-input, .dx-textarea { width: 100%; box-sizing: border-box; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-specific-input-major); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; padding: 7px 10px; outline: none; }
.dx-input:focus, .dx-textarea:focus { border-color: var(--dsw-alias-state-business-primary); }
.dx-input[aria-invalid='true'] { border-color: var(--dsw-alias-state-error-primary); }
.dx-input[aria-invalid='true']:focus { box-shadow: 0 0 0 2px var(--dsw-alias-bg-layer-2) inset; }
.dx-input::placeholder, .dx-textarea::placeholder { color: var(--dsw-alias-label-tertiary); }
.dx-textarea { resize: vertical; min-height: 220px; line-height: 19px; }
.dx-hint { color: var(--dsw-alias-label-tertiary); font-size: 10.5px; line-height: 15px; }
.dx-field-meta { display: flex; align-items: baseline; gap: 8px; }
.dx-counter { margin-left: auto; color: var(--dsw-alias-label-tertiary); font-size: 10px; font-variant-numeric: tabular-nums; }
.dx-member-picker { display: flex; flex-direction: column; gap: 7px; }
.dx-member-search { max-width: 260px; flex: none; }
.dx-member-list { display: flex; flex-direction: column; gap: 1px; max-height: 226px; overflow-y: auto; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; padding: 5px; background: var(--dsw-alias-bg-layer-1); scrollbar-width: thin; }
.dx-member-row { display: flex; align-items: center; gap: 9px; padding: 6px 7px; border-radius: 7px; cursor: pointer; border: none; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; text-align: left; }
.dx-member-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dx-member-row[data-selected='true'] { background: var(--dsw-alias-state-business-tertiary); }
.dx-check { display: inline-flex; align-items: center; justify-content: center; width: 15px; height: 15px; flex: none; border-radius: 4px; border: 1.5px solid var(--dsw-alias-border-l3); color: transparent; }
.dx-member-row[data-selected='true'] .dx-check { background: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-label-primary-foreground); }
.dx-member-row-main { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.dx-member-row-name { font-size: 12.5px; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dx-member-row-direction { color: var(--dsw-alias-label-tertiary); font-size: 10.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dx-tone-business { --dx-tone: var(--dsw-alias-state-business-primary); --dx-soft: var(--dsw-alias-state-business-tertiary); }
.dx-tone-success { --dx-tone: var(--dsw-alias-state-success-primary); --dx-soft: var(--dsw-alias-state-success-tertiary); }
.dx-tone-warn { --dx-tone: var(--dsw-alias-state-warn-primary); --dx-soft: var(--dsw-alias-state-warn-tertiary); }
.dx-tone-error { --dx-tone: var(--dsw-alias-state-error-primary); --dx-soft: var(--dsw-alias-bg-layer-2); }
.dx-tone-idle { --dx-tone: var(--dsw-alias-label-secondary); --dx-soft: var(--dsw-alias-bg-layer-2); }
.dx-tag-muted { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
.dx-role-host { position: relative; display: inline-flex; min-width: 0; flex: none; }
.dx-role-trigger { display: inline-flex; align-items: center; gap: 5px; height: 28px; max-width: 232px; padding: 0 7px; border: 1px solid transparent; border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease; }
.dx-role-trigger:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dx-role-trigger[data-selected='true'] { background: var(--dsw-alias-state-business-tertiary); border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }
.dx-role-trigger[data-default='true'] .dx-role-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.dx-role-trigger:disabled { opacity: 0.55; cursor: default; }
.dx-role-trigger:focus-visible, .dx-role-item:focus-visible, .dx-switch:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.dx-role-label { max-width: 148px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.dx-role-chevron { opacity: 0.66; flex: none; }
.dx-role-menu { position: fixed; z-index: 1000; display: flex; flex-direction: column; width: 340px; max-width: calc(100vw - 16px); max-height: min(470px, 64vh); border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); font-size: 12.5px; box-shadow: 0 16px 40px var(--dsw-alias-bg-mask-3); overflow: hidden; }
.dx-role-menu[data-inline='true'] { position: absolute; right: 0; bottom: calc(100% + 6px); }
.dx-role-menu-head { display: flex; flex-direction: column; gap: 3px; padding: 12px 14px 9px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex: none; }
.dx-role-menu-title { font-size: 13px; line-height: 18px; font-weight: 650; }
.dx-role-menu-hint { color: var(--dsw-alias-label-tertiary); font-size: 10.5px; line-height: 15px; }
.dx-role-menu-search { padding: 8px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex: none; min-width: 0; }
.dx-role-menu-search .dx-search { box-sizing: border-box; width: 100%; max-width: 100%; min-width: 0; flex: 0 1 auto; }
.dx-role-tabs { display: flex; gap: 4px; padding: 6px 8px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); flex: none; }
.dx-role-tab { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; padding: 6px 8px; border: 1px solid transparent; border-bottom: 2px solid transparent; border-radius: 8px 8px 0 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.dx-role-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dx-role-tab[data-active='true'] { border-color: var(--dsw-alias-state-business-primary); border-bottom-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); }
.dx-role-tab-count { display: inline-flex; align-items: center; justify-content: center; min-width: 17px; height: 16px; padding: 0 4px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-tertiary); font-size: 9.5px; font-weight: 700; }
.dx-role-tab[data-active='true'] .dx-role-tab-count { background: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-label-primary-foreground); }
.dx-role-menu-body { display: flex; flex-direction: column; gap: 1px; padding: 6px; overflow-y: auto; min-height: 0; scrollbar-width: thin; }
.dx-role-section { position: sticky; top: 0; z-index: 1; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 6px 8px 3px; background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-tertiary); font-size: 9.5px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; }
.dx-role-section-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dx-role-section-count { flex: none; letter-spacing: 0; text-transform: none; opacity: 0.62; font-weight: 600; }
.dx-role-item { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 38px; padding: 6px 8px; border: none; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; text-align: left; cursor: pointer; }
.dx-role-item:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dx-role-item[data-selected='true'] { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); }
.dx-role-item:disabled { opacity: 0.55; cursor: default; }
.dx-role-avatar { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 28px; height: 28px; border-radius: 9px; background: var(--dx-soft); color: var(--dx-tone); font-size: 10.5px; font-weight: 700; }
.dx-role-item-main { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.dx-role-item-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; font-weight: 600; }
.dx-role-item-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-tertiary); font-size: 10.5px; }
.dx-role-item[data-selected='true'] .dx-role-item-meta { color: var(--dsw-alias-state-business-primary); opacity: 0.8; }
.dx-role-check { flex: none; color: var(--dsw-alias-state-business-primary); }
.dx-role-clear { display: flex; align-items: center; gap: 9px; width: 100%; padding: 7px 8px; border: none; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; text-align: left; cursor: pointer; }
.dx-role-clear:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dx-role-clear[data-selected='true'] { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); }
.dx-role-clear-main { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.dx-role-empty { padding: 22px 14px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dx-role-error { margin: 8px 10px 2px; }
.dx-exec { display: flex; flex-direction: column; gap: 0; margin: 4px 0; padding: 8px 11px; border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--dsw-alias-state-business-primary); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); }
.dx-exec-wait { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 16px; }
.dx-exec-item { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 6px 0; }
.dx-exec-item:first-child { padding-top: 0; }
.dx-exec-item:last-child { padding-bottom: 0; }
.dx-exec-item + .dx-exec-item { border-top: 1px solid var(--dsw-alias-border-l1); }
.dx-exec-row { display: flex; align-items: baseline; gap: 6px; min-width: 0; font-size: 12.5px; line-height: 19px; flex-wrap: wrap; }
.dx-exec-from { flex: none; min-width: 0; font-weight: 700; color: var(--dsw-alias-label-primary); white-space: normal; overflow-wrap: anywhere; }
.dx-exec-arrow { flex: none; font-weight: 700; color: var(--dsw-alias-state-business-primary); }
.dx-exec-name { font-weight: 700; font-size: 13px; color: var(--dsw-alias-label-primary); white-space: normal; overflow-wrap: anywhere; min-width: 0; }
.dx-exec-meta { flex: none; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }
.dx-exec-note { flex: 1 1 100%; min-width: 0; margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 16px; white-space: normal; overflow-wrap: anywhere; }
.dx-exec-link { flex: none; min-width: 0; margin: 0; padding: 0; border: none; border-bottom: 1px dotted var(--dsw-alias-border-l2); border-radius: 0; background: none; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; font-weight: 700; text-align: left; white-space: normal; overflow-wrap: anywhere; cursor: pointer; }
.dx-exec-link:hover { border-bottom-style: solid; border-bottom-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }
.dx-exec-link:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.dx-exec-task { display: flex; align-items: baseline; gap: 7px; min-width: 0; padding: 5px 9px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); }
.dx-exec-task-label { flex: none; color: var(--dsw-alias-state-business-primary); font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.dx-exec-task-text { min-width: 0; color: var(--dsw-alias-label-primary); font-size: 12.5px; line-height: 18px; white-space: normal; overflow-wrap: anywhere; }
.dx-exec-status { flex: none; display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); font-size: 11px; line-height: 16px; font-weight: 600; white-space: nowrap; }
.dx-exec-status::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.dx-exec-status[data-tone='busy'] { color: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); }
.dx-exec-status[data-tone='done'] { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
.dx-exec-status[data-tone='warn'] { color: var(--dsw-alias-label-secondary); }
.dx-exec-status[data-tone='error'] { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.dx-exec-artifact { display: flex; flex-direction: column; gap: 4px; margin-top: 4px; padding: 7px 9px; border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--dsw-alias-state-business-primary); border-radius: 6px; background: var(--dsw-alias-bg-layer-2); }
.dx-exec-artifact[data-kind='result'] { border-left-color: var(--dsw-alias-state-success-primary); }
.dx-exec-artifact-text { margin: 0; color: var(--dsw-alias-label-primary); font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; font-size: 12px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 220px; overflow-y: auto; }
.dx-toasts { position: fixed; right: 14px; bottom: 88px; z-index: 1200; display: flex; flex-direction: column; gap: 6px; width: min(300px, calc(100vw - 24px)); pointer-events: none; }
.dx-toast { pointer-events: auto; display: flex; align-items: center; gap: 6px; padding: 6px 7px 6px 9px; border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--dsw-alias-state-business-primary); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 4px 14px var(--dsw-alias-bg-mask-2); color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 15px; }
.dx-toast[data-tone='done'] { border-left-color: var(--dsw-alias-state-success-primary); }
.dx-toast[data-tone='warn'] { border-left-color: var(--dsw-alias-label-tertiary); }
.dx-toast[data-tone='error'] { border-left-color: var(--dsw-alias-state-error-primary); }
.dx-toast-body { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.dx-toast-title { color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 15px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dx-toast-summary { color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dx-toast-close { flex: none; width: 18px; height: 18px; margin: 0; padding: 0; border: none; border-radius: 5px; background: none; color: var(--dsw-alias-label-tertiary); font-size: 14px; line-height: 16px; cursor: pointer; }
.dx-toast-close:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dx-toast-close:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.dx-settings { display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 780px; padding: 2px 0 24px; color: var(--dsw-alias-label-primary); font-size: 13px; }
.dx-memory-global { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--dsw-alias-state-business-primary); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
.dx-memory-global-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dx-memory-global-title { font-size: 12.5px; line-height: 17px; font-weight: 700; color: var(--dsw-alias-label-primary); }
.dx-memory-global-hint { font-size: 11.5px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.dx-settings-head { display: flex; align-items: flex-start; gap: 12px; }
.dx-settings-head-main { min-width: 0; flex: 1; }
.dx-settings-title { margin: 0; font-size: 17px; line-height: 23px; font-weight: 700; letter-spacing: -0.01em; }
.dx-settings-subtitle { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; max-width: 68ch; }
.dx-settings-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dx-settings-group { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.dx-settings-group-head { display: flex; align-items: center; gap: 8px; padding: 9px 13px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); font-size: 12px; font-weight: 650; }
.dx-settings-count { margin-left: auto; color: var(--dsw-alias-label-tertiary); font-size: 10.5px; font-weight: 500; }
.dx-settings-row { display: flex; align-items: center; gap: 10px; padding: 9px 13px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dx-settings-row:last-child { border-bottom: none; }
.dx-settings-row[data-disabled='true'] .dx-settings-row-main { opacity: 0.62; }
.dx-settings-row-main { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.dx-settings-row-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; font-weight: 600; }
.dx-settings-row-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-tertiary); font-size: 10.5px; }
.dx-settings-empty { padding: 18px 13px; color: var(--dsw-alias-label-tertiary); font-size: 12px; text-align: center; }
.dx-settings-loading { display: flex; align-items: center; gap: 8px; padding: 28px 4px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.dx-switch { position: relative; flex: none; width: 34px; height: 18px; padding: 0; border: none; border-radius: 999px; background: var(--dsw-alias-state-idle-primary); cursor: pointer; transition: background-color 120ms ease; }
.dx-switch[aria-checked='true'] { background: var(--dsw-alias-state-success-primary); }
.dx-switch:disabled { opacity: 0.5; cursor: default; }
.dx-switch-thumb { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--dsw-alias-switch-thumb); box-shadow: 0 1px 2px var(--dsw-alias-bg-mask-2); transition: left 120ms ease; }
.dx-switch[aria-checked='true'] .dx-switch-thumb { left: 18px; }
@media (max-width: 760px) {
  .dx-scroll { padding: 14px; }
  .dx-head { flex-direction: column; gap: 10px; }
  .dx-head-actions { width: 100%; }
  .dx-subtitle { margin-left: 0; }
  .dx-search { flex-basis: 100%; }
  .dx-grid { grid-template-columns: 1fr; }
  .dx-overlay { padding: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .dx-spinner { animation-duration: 2.4s; }
  .dx-card, .dx-btn { transition: none; }
}
`

    // ---- dialogs and views --------------------------------------------------

    /**
     * Render one modal. Focus moves inside, Tab stays inside, Escape closes.
     * @param {object} props
     * @param {string} props.title
     * @param {() => void} props.onClose
     * @param {any} props.children
     * @param {any} [props.footer]
     * @param {string} [props.size]
     * @param {{ (key: string): string }} props.t
     */
    function Modal({ title, onClose, children, footer, size, t }) {
      const dialogRef = React.useRef(null)
      const closeRef = React.useRef(onClose)
      React.useEffect(() => {
        closeRef.current = onClose
      }, [onClose])
      React.useEffect(() => {
        const node = dialogRef.current
        if (!node) return undefined
        const previousFocus = document.activeElement
        const selector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        const focusables = () => [...node.querySelectorAll(selector)].filter((element) => element.offsetParent !== null)
        const initial = node.querySelector('input:not([disabled]), textarea:not([disabled]), select:not([disabled])') ?? focusables()[0]
        if (initial !== null && initial !== undefined) initial.focus()
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            closeRef.current()
            return
          }
          if (event.key !== 'Tab') return
          const list = focusables()
          if (list.length === 0) return
          const first = list[0]
          const last = list[list.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          if (previousFocus !== null && previousFocus !== undefined && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
            previousFocus.focus()
          }
        }
      }, [])
      return h(
        'div',
        {
          className: 'dx-overlay',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) closeRef.current()
          },
        },
        h(
          'div',
          {
            className: 'dx-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': title,
            'data-size': size ?? 'form',
            ref: dialogRef,
          },
          h(
            'header',
            { className: 'dx-dialog-head' },
            h('h2', { className: 'dx-dialog-title' }, title),
            h(
              'button',
              { type: 'button', className: 'dx-iconbtn', 'aria-label': t('action.close'), onClick: onClose },
              Glyph('close'),
            ),
          ),
          h('div', { className: 'dx-dialog-body', 'data-size': size ?? 'form' }, children),
          footer === undefined ? null : h('footer', { className: 'dx-dialog-foot' }, footer),
        ),
      )
    }

    /** Small inline error/notice banner. */
    function Banner({ kind = 'error', children, onDismiss, t }) {
      return h(
        'div',
        { className: 'dx-banner', 'data-kind': kind, role: kind === 'error' ? 'alert' : undefined },
        h('span', { style: { marginTop: '1px', flex: 'none' } }, Glyph(kind === 'error' ? 'warning' : 'check', 15)),
        h('div', { className: 'dx-banner-text' }, children),
        onDismiss === undefined
          ? null
          : h(
              'button',
              { type: 'button', className: 'dx-link dx-link-inline', onClick: onDismiss, 'aria-label': t('action.dismiss') },
              t('action.dismiss'),
            ),
      )
    }

    /**
     * Expert create/edit form with the description generator.
     * @param {object} props
     * @param {'new' | 'edit'} props.mode
     * @param {any} [props.initial]
     * @param {string[]} props.directions
     * @param {ReturnType<typeof createApi>} props.api
     * @param {(key: string, vars?: Record<string, string | number>) => string} props.t
     * @param {() => void} props.onClose
     * @param {(data: any, message: string) => void} props.onSaved
     */
    function ExpertDialog({ mode, initial, directions, api, t, onClose, onSaved }) {
      const editing = mode === 'edit'
      const [name, setName] = React.useState(initial?.name ?? '')
      const [direction, setDirection] = React.useState(initial?.direction ?? '')
      const [gender, setGender] = React.useState(initial?.gender ?? '')
      const [icon, setIcon] = React.useState(() => {
        const choices = faceIdsForGender(initial?.gender ?? '')
        return choices.includes(initial?.icon) ? initial.icon : choices[0]
      })
      const [description, setDescription] = React.useState(initial?.description ?? '')
      const [saving, setSaving] = React.useState(false)
      const [improving, setImproving] = React.useState(false)
      const [error, setError] = React.useState(null)
      const [improveError, setImproveError] = React.useState(null)
      const [beforeImprove, setBeforeImprove] = React.useState(null)
      const [improvedBy, setImprovedBy] = React.useState(null)
      const [fieldError, setFieldError] = React.useState(null)
      const nameRef = React.useRef(null)
      const directionRef = React.useRef(null)
      const limit = initial?.limit ?? 12000

      const canImprove = name.trim() !== '' && direction.trim() !== '' && !improving && !saving

      async function improve() {
        if (!canImprove) return
        setImproving(true)
        setImproveError(null)
        try {
          const result = await api.call('improve', {
            name: name.trim(),
            direction: direction.trim(),
            description: description.trim(),
          })
          setBeforeImprove(description)
          setDescription(result.text ?? '')
          setImprovedBy(typeof result.model === 'string' ? result.model : null)
        } catch (failure) {
          setImproveError(failure instanceof Error ? failure.message : String(failure))
        } finally {
          setImproving(false)
        }
      }

      async function submit(event) {
        event.preventDefault()
        if (name.trim() === '') {
          setError(t('form.nameRequired'))
          setFieldError('name')
          nameRef.current?.focus()
          return
        }
        if (direction.trim() === '') {
          setError(t('form.directionRequired'))
          setFieldError('direction')
          directionRef.current?.focus()
          return
        }
        if (gender === '') {
          setError(t('form.genderRequired'))
          setFieldError('gender')
          document.getElementById('dx-expert-gender')?.focus()
          return
        }
        setFieldError(null)
        setSaving(true)
        setError(null)
        try {
          const data = await api.call('expert.save', {
            id: initial?.id,
            name: name.trim(),
            direction: direction.trim(),
            gender,
            icon,
            description: description.trim(),
          })
          onSaved(data, t('notice.expertSaved'))
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : String(failure))
        } finally {
          setSaving(false)
        }
      }

      return h(
        Modal,
        {
          title: t(editing ? 'form.editExpert' : 'form.newExpert'),
          onClose: saving ? () => {} : onClose,
          t,
          footer: h(
            React.Fragment,
            null,
            h('button', { type: 'button', className: 'dx-btn dx-btn-ghost', onClick: onClose, disabled: saving }, t('action.cancel')),
            h('button', { type: 'submit', form: 'dx-expert-form', className: 'dx-btn dx-btn-primary', disabled: saving || improving }, saving ? t('action.saving') : t('action.save')),
          ),
        },
        h(
          'form',
          { id: 'dx-expert-form', className: 'dx-field', style: { gap: '13px' }, onSubmit: submit, 'aria-busy': saving },
          h(
            'div',
            { className: 'dx-field' },
            h('label', { className: 'dx-label', htmlFor: 'dx-expert-name' }, t('form.name'), h('span', { className: 'dx-label-required', 'aria-hidden': true }, '*')),
            h('input', {
              id: 'dx-expert-name',
              className: 'dx-input',
              ref: nameRef,
              value: name,
              maxLength: 80,
              placeholder: t('form.namePlaceholder'),
              'aria-invalid': fieldError === 'name' ? 'true' : 'false',
              onChange: (event) => {
                setName(event.target.value)
                if (fieldError === 'name') setFieldError(null)
              },
            }),
          ),
          h(
            'div',
            { className: 'dx-field' },
            h('label', { className: 'dx-label', htmlFor: 'dx-expert-direction' }, t('form.direction'), h('span', { className: 'dx-label-required', 'aria-hidden': true }, '*')),
            h('input', {
              id: 'dx-expert-direction',
              className: 'dx-input',
              ref: directionRef,
              value: direction,
              maxLength: 60,
              list: 'dx-directions',
              placeholder: t('form.directionPlaceholder'),
              'aria-invalid': fieldError === 'direction' ? 'true' : 'false',
              'aria-describedby': 'dx-expert-direction-hint',
              onChange: (event) => {
                setDirection(event.target.value)
                if (fieldError === 'direction') setFieldError(null)
              },
            }),
            h('datalist', { id: 'dx-directions' }, directions.map((entry) => h('option', { key: entry, value: entry }))),
            h('span', { className: 'dx-hint', id: 'dx-expert-direction-hint' }, t('form.directionHint')),
          ),
          h(
            'div',
            { className: 'dx-field' },
            h('label', { className: 'dx-label', htmlFor: 'dx-expert-gender' }, t('form.gender'), h('span', { className: 'dx-label-required', 'aria-hidden': true }, '*')),
            h(
              'select',
              {
                id: 'dx-expert-gender',
                className: 'dx-input',
                value: gender,
                'aria-invalid': fieldError === 'gender' ? 'true' : 'false',
                onChange: (event) => {
                  const next = event.target.value
                  setGender(next)
                  const choices = faceIdsForGender(next)
                  if (!choices.includes(icon)) setIcon(choices[0])
                  if (fieldError === 'gender') setFieldError(null)
                },
              },
              h('option', { value: '' }, t('form.genderUnspecified')),
              h('option', { value: 'female' }, t('form.genderFemale')),
              h('option', { value: 'male' }, t('form.genderMale')),
            ),
            h('span', { className: 'dx-hint' }, t('form.genderHint')),
          ),
          h(
            'div',
            { className: 'dx-field' },
            h('span', { className: 'dx-label' }, t('form.expertIcon')),
            h(IconPicker, { kind: 'expert', value: icon, onChange: setIcon, t, gender }),
            h('span', { className: 'dx-hint' }, t('form.expertIconHint')),
          ),
          h(
            'div',
            { className: 'dx-field' },
            h(
              'div',
              { className: 'dx-label-row' },
              h('label', { className: 'dx-label', htmlFor: 'dx-expert-description' }, t('form.description')),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dx-btn dx-btn-secondary',
                  onClick: improve,
                  disabled: !canImprove,
                  title: canImprove ? t('action.improve') : t('form.improveHint'),
                  'aria-describedby': 'dx-expert-improve-hint',
                },
                improving ? h('span', { className: 'dx-spinner' }) : Glyph('sparkle', 14),
                improving ? t('action.improving') : t('action.improve'),
              ),
            ),
            h('textarea', {
              id: 'dx-expert-description',
              className: 'dx-textarea',
              value: description,
              maxLength: limit,
              rows: 7,
              placeholder: t('form.descriptionPlaceholder'),
              'aria-describedby': 'dx-expert-description-hint',
              onChange: (event) => { setDescription(event.target.value) },
            }),
            h(
              'div',
              { className: 'dx-field-meta' },
              h(
                'span',
                { className: 'dx-hint', id: 'dx-expert-description-hint' },
                h('span', { id: 'dx-expert-improve-hint' }, canImprove ? t('form.descriptionHint') : t('form.improveHint')),
              ),
              h('span', { className: 'dx-counter' }, `${description.length} / ${limit}`),
            ),
            improvedBy === null ? null : h('span', { className: 'dx-hint' }, t('form.improvedBy', { model: improvedBy })),
            beforeImprove === null
              ? null
              : h(
                  'button',
                  {
                    type: 'button',
                    className: 'dx-link dx-link-inline',
                    onClick: () => {
                      setDescription(beforeImprove)
                      setBeforeImprove(null)
                      setImprovedBy(null)
                    },
                  },
                  t('action.restore'),
                ),
          ),
          improveError === null ? null : h(Banner, { kind: 'error', t, onDismiss: () => { setImproveError(null) } }, t('form.improveError', { message: improveError })),
          error === null ? null : h(Banner, { kind: 'error', t, onDismiss: () => { setError(null) } }, error),
        ),
      )
    }

    /**
     * Group create/edit form with the member picker.
     * @param {object} props
     * @param {'new' | 'edit'} props.mode
     * @param {any} [props.initial]
     * @param {any[]} props.experts
     * @param {ReturnType<typeof createApi>} props.api
     * @param {(key: string, vars?: Record<string, string | number>) => string} props.t
     * @param {() => void} props.onClose
     * @param {(data: any, message: string) => void} props.onSaved
     */
    function GroupDialog({ mode, initial, experts, api, t, onClose, onSaved, limit = 12000 }) {
      const editing = mode === 'edit'
      const [name, setName] = React.useState(initial?.name ?? '')
      const [icon, setIcon] = React.useState(initial?.icon ?? 'group-1')
      const [description, setDescription] = React.useState(initial?.description ?? '')
      const [selected, setSelected] = React.useState(() => new Set(initial?.expertIds ?? []))
      const [query, setQuery] = React.useState('')
      const [saving, setSaving] = React.useState(false)
      const [error, setError] = React.useState(null)
      const [nameInvalid, setNameInvalid] = React.useState(false)
      const nameRef = React.useRef(null)

      const visible = experts.filter((expert) => matches(query, expert.name, expert.direction, expert.description))

      function toggle(id) {
        setSelected((current) => {
          const next = new Set(current)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      async function submit(event) {
        event.preventDefault()
        if (name.trim() === '') {
          setError(t('form.groupNameRequired'))
          setNameInvalid(true)
          nameRef.current?.focus()
          return
        }
        setNameInvalid(false)
        setSaving(true)
        setError(null)
        try {
          const data = await api.call('group.save', {
            id: initial?.id,
            name: name.trim(),
            icon,
            description: description.trim(),
            expertIds: [...selected],
          })
          onSaved(data, t('notice.groupSaved'))
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : String(failure))
        } finally {
          setSaving(false)
        }
      }

      return h(
        Modal,
        {
          title: t(editing ? 'form.editGroup' : 'form.newGroup'),
          onClose: saving ? () => {} : onClose,
          t,
          footer: h(
            React.Fragment,
            null,
            h('button', { type: 'button', className: 'dx-btn dx-btn-ghost', onClick: onClose, disabled: saving }, t('action.cancel')),
            h('button', { type: 'submit', form: 'dx-group-form', className: 'dx-btn dx-btn-primary', disabled: saving }, saving ? t('action.saving') : t('action.save')),
          ),
        },
        h(
          'form',
          { id: 'dx-group-form', className: 'dx-field', style: { gap: '13px' }, onSubmit: submit, 'aria-busy': saving },
          h(
            'div',
            { className: 'dx-field' },
            h('label', { className: 'dx-label', htmlFor: 'dx-group-name' }, t('form.groupName'), h('span', { className: 'dx-label-required', 'aria-hidden': true }, '*')),
            h('input', {
              id: 'dx-group-name',
              className: 'dx-input',
              ref: nameRef,
              value: name,
              maxLength: 80,
              placeholder: t('form.groupNamePlaceholder'),
              'aria-invalid': nameInvalid ? 'true' : 'false',
              onChange: (event) => {
                setName(event.target.value)
                if (nameInvalid) setNameInvalid(false)
              },
            }),
          ),
          h(
            'div',
            { className: 'dx-field' },
            h('span', { className: 'dx-label' }, t('form.groupIcon')),
            h(IconPicker, { kind: 'group', value: icon, onChange: setIcon, t }),
            h('span', { className: 'dx-hint' }, t('form.groupIconHint')),
          ),
          h(
            'div',
            { className: 'dx-field' },
            h('label', { className: 'dx-label', htmlFor: 'dx-group-description' }, t('form.groupDescription')),
            h('textarea', {
              id: 'dx-group-description',
              className: 'dx-textarea',
              value: description,
              maxLength: limit,
              rows: 5,
              placeholder: t('form.groupPlaceholder'),
              onChange: (event) => { setDescription(event.target.value) },
            }),
            h(
              'div',
              { className: 'dx-field-meta' },
              h('span', { className: 'dx-hint' }, t('form.groupPlaceholder')),
              h('span', { className: 'dx-counter' }, `${description.length} / ${limit}`),
            ),
          ),
          h(
            'div',
            { className: 'dx-field' },
            h('span', { className: 'dx-label' }, t('form.members'), h('span', { className: 'dx-counter', 'aria-live': 'polite' }, t('count.selected', { n: selected.size }))),
            experts.length === 0
              ? h('span', { className: 'dx-hint' }, t('form.membersEmpty'))
              : h(
                  'div',
                  { className: 'dx-member-picker' },
                  h(
                    'div',
                    { className: 'dx-search dx-member-search' },
                    Glyph('search', 14),
                    h('input', {
                      type: 'search',
                      value: query,
                      placeholder: t('search.membersPlaceholder'),
                      'aria-label': t('search.membersPlaceholder'),
                      onChange: (event) => { setQuery(event.target.value) },
                    }),
                  ),
                  h(
                    'div',
                    { className: 'dx-member-list', role: 'group', 'aria-label': t('form.members') },
                    visible.length === 0
                      ? h('span', { className: 'dx-hint', style: { padding: '10px 8px' } }, t('empty.search.body'))
                      : visible.map((expert) =>
                          h(
                            'button',
                            {
                              key: expert.id,
                              type: 'button',
                              className: 'dx-member-row',
                              'data-selected': selected.has(expert.id) ? 'true' : 'false',
                              'aria-pressed': selected.has(expert.id),
                              onClick: () => { toggle(expert.id) },
                            },
                            h('span', { className: 'dx-check', 'aria-hidden': true }, Glyph('check', 11)),
                            h(
                              'span',
                              { className: 'dx-member-row-main' },
                              h('span', { className: 'dx-member-row-name' }, expert.name),
                              h('span', { className: 'dx-member-row-direction' }, expert.direction || t('direction.unknown')),
                            ),
                          ),
                        ),
                  ),
                ),
          ),
          error === null ? null : h(Banner, { kind: 'error', t, onDismiss: () => { setError(null) } }, error),
        ),
      )
    }

    /**
     * Confirm a destructive action.
     * @param {object} props
     * @param {string} props.title
     * @param {string} props.body
     * @param {string} props.confirmLabel
     * @param {() => void} props.onCancel
     * @param {() => void} props.onConfirm
     * @param {boolean} props.busy
     * @param {(key: string) => string} props.t
     */
    function ConfirmDialog({ title, body, confirmLabel, onCancel, onConfirm, busy, t }) {
      return h(
        Modal,
        {
          title,
          onClose: busy ? () => {} : onCancel,
          size: 'confirm',
          t,
          footer: h(
            React.Fragment,
            null,
            h('button', { type: 'button', className: 'dx-btn dx-btn-ghost', onClick: onCancel, disabled: busy }, t('action.cancel')),
            h('button', { type: 'button', className: 'dx-btn dx-btn-danger', onClick: onConfirm, disabled: busy }, confirmLabel),
          ),
        },
        h('p', { className: 'dx-description', style: { fontSize: '12.5px' } }, body),
      )
    }

    /** One expert card. */
    function ExpertCard({ expert, groups, t, onEdit, onDelete, onToggle, busy, selected = false, onSelect }) {
      const [expanded, setExpanded] = React.useState(false)
      const preview = plainPreview(expert.description)
      const long = preview.length > 260
      return h(
        'article',
        { className: `dx-card dx-tone-${toneOf(expert.direction)}`, 'data-selected': selected ? 'true' : 'false' },
        h(
          'div',
          { className: 'dx-card-head' },
          h(RoleIcon, { kind: 'expert', icon: expert.icon, name: expert.name, direction: expert.direction, size: 36 }),
          h(
            'div',
            { className: 'dx-card-title' },
            h('h3', { className: 'dx-name', title: expert.name }, expert.name),
            h('span', { className: 'dx-direction', title: directionLabel(expert.direction) || t('direction.unknown') }, directionLabel(expert.direction) || t('direction.unknown')),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dx-card-select',
              'data-checked': selected ? 'true' : 'false',
              'aria-pressed': selected,
              'aria-label': t('select.toggle', { name: expert.name }),
              title: t('select.toggle', { name: expert.name }),
              onClick: (event) => { event.stopPropagation(); onSelect(expert.id) },
            },
            Glyph('check', 12),
          ),
        ),
        h(
          'p',
          { className: 'dx-description', 'data-clamped': long && !expanded ? 'true' : 'false', 'data-expanded': expanded ? 'true' : 'false' },
          expert.description === '' ? t('expert.noDescription') : (expanded ? expert.description : preview),
        ),
        long && !expanded
          ? h('button', { type: 'button', className: 'dx-link dx-link-inline', onClick: () => { setExpanded(true) } }, t('action.expand'))
          : long && expanded
            ? h('button', { type: 'button', className: 'dx-link dx-link-inline', onClick: () => { setExpanded(false) } }, t('action.collapse'))
            : null,
        h(
          'div',
          { className: 'dx-card-foot' },
          h(
            'div',
            { className: 'dx-card-tags', title: groups.map((group) => group.name).join(', ') },
            h(
              'span',
              {
                className: 'dx-tag dx-tag-level',
                'data-level': expert.level?.id ?? 'junior',
                title: `${expert.level?.label ?? 'Junior'} · ${expert.experience?.points ?? 0} · ${t('card.levelHint')}`,
              },
              expert.level?.label ?? 'Junior',
            ),
            expert.origin !== undefined && expert.origin !== 'seed'
              ? h('span', { className: 'dx-tag dx-tag-new', title: t('card.newHint') }, t('card.new'))
              : null,
            (expert.collaboration?.total ?? 0) > 0
              ? h(
                  'span',
                  {
                    className: 'dx-tag dx-tag-collab',
                    title: t('card.collaborationHint', { name: expert.collaboration?.topPartners?.[0]?.name ?? '—' }),
                  },
                  t('card.collaboration', { n: expert.collaboration.total }),
                )
              : null,
            expert.enabled === false ? h('span', { className: 'dx-tag dx-tag-muted' }, t('card.hiddenInDialog')) : null,
            groups.length === 0
              ? null
              : h('span', { className: 'dx-tag' }, countLabel(groups.length, t('count.groups'))),
          ),
          h(
            'div',
            { className: 'dx-card-switch' },
            h(SettingsSwitch, {
              checked: expert.enabled !== false,
              disabled: busy === true,
              label: expert.enabled === false ? t('card.enableExpert') : t('card.disableExpert'),
              onChange: (next) => { onToggle(expert, next) },
            }),
          ),
          h(
            'div',
            { className: 'dx-card-actions' },
            h('button', { type: 'button', className: 'dx-link', onClick: () => { onEdit(expert) } }, t('action.edit')),
            h('button', { type: 'button', className: 'dx-link dx-link-danger', onClick: () => { onDelete(expert) } }, t('action.delete')),
          ),
        ),
      )
    }

    /** One group card with an expandable member list. */
    function GroupCard({ group, members, t, onEdit, onDelete, onToggle, busy }) {
      const [expanded, setExpanded] = React.useState(false)
      const [descExpanded, setDescExpanded] = React.useState(false)
      const preview = plainPreview(group.description)
      const personaStyle = /^Ты\s*—/u.test(String(group.description).trim())
      const roles = members.map((expert) => roleOf(expert.name))
      const composition = members.length === 0
        ? ''
        : `${countLabel(members.length, t('count.members'))}: ${roles.slice(0, 3).join(', ')}${members.length > 3 ? ` ${t('group.andMore', { n: members.length - 3 })}` : ''}`
      const summary = personaStyle ? composition : shortDescription(group.description)
      const clipped = summary.endsWith('…')
      const rest = clipped ? '' : preview.slice(summary.length).trim()
      const longDescription = group.description !== '' && (personaStyle || clipped || rest !== '')
      const summaryLine = members.slice(0, 3).map((expert) => shortName(expert.name)).join(', ')
      return h(
        'article',
        { className: 'dx-card dx-group-card' },
        h(
          'div',
          { className: 'dx-card-head' },
          h(RoleIcon, { kind: 'group', icon: group.icon, name: group.name, size: 42 }),
          h(
            'div',
            { className: 'dx-card-title' },
            h('h3', { className: 'dx-name', title: group.name }, group.name),
            h('span', { className: 'dx-member-direction' }, countLabel(members.length, t('count.members'))),
          ),
        ),
        group.description === '' ? null : h('p', { className: 'dx-group-summary', title: summary }, summary),
        group.description === '' ? h('p', { className: 'dx-description' }, t('group.noDescription')) : null,
        descExpanded ? h('p', { className: 'dx-description' }, group.description) : null,
        longDescription
          ? h(
              'button',
              {
                type: 'button',
                className: 'dx-link dx-link-inline',
                onClick: () => { setDescExpanded((value) => !value) },
                'aria-expanded': descExpanded,
              },
              descExpanded ? t('action.collapse') : t('action.expand'),
            )
          : null,
        members.length === 0
          ? h('span', { className: 'dx-members-summary' }, t('group.noMembers'))
          : h(
              'span',
              { className: 'dx-members-summary' },
              summaryLine,
              members.length > 3 ? ` ${t('group.andMore', { n: members.length - 3 })}` : '',
            ),
        members.length === 0
          ? null
          : h(
              React.Fragment,
              null,
              h(
                'button',
                {
                  type: 'button',
                  className: 'dx-link dx-link-inline',
                  onClick: () => { setExpanded((value) => !value) },
                  'aria-expanded': expanded,
                },
                expanded ? t('action.hideMembers') : `${t('action.showMembers')} · ${countLabel(members.length, t('count.members'))}`,
              ),
              expanded
                ? h(
                    'ul',
                    { className: 'dx-members' },
                    members.map((expert) =>
                      h(
                        'li',
                        { key: expert.id, className: 'dx-member' },
                        h('span', { className: 'dx-member-name' }, expert.name),
                        h('span', { className: 'dx-member-direction' }, directionLabel(expert.direction) || t('direction.unknown')),
                      ),
                    ),
                  )
                : null,
            ),
        h(
          'div',
          { className: 'dx-card-foot' },
          h(
            'div',
            { className: 'dx-card-tags' },
            group.enabled === false ? h('span', { className: 'dx-tag dx-tag-muted' }, t('card.hiddenGroupInDialog')) : null,
          ),
          h(
            'div',
            { className: 'dx-card-switch' },
            h(SettingsSwitch, {
              checked: group.enabled !== false,
              disabled: busy === true,
              label: group.enabled === false ? t('card.enableGroup') : t('card.disableGroup'),
              onChange: (next) => { onToggle(group, next) },
            }),
          ),
          h(
            'div',
            { className: 'dx-card-actions' },
            h('button', { type: 'button', className: 'dx-link', onClick: () => { onEdit(group) } }, t('action.edit')),
            h('button', { type: 'button', className: 'dx-link dx-link-danger', onClick: () => { onDelete(group) } }, t('action.delete')),
          ),
        ),
      )
    }

    /** The page itself. */
    function ExpertsPage({ t, api }) {
      const [data, setData] = React.useState(null)
      const [status, setStatus] = React.useState('loading')
      const [loadError, setLoadError] = React.useState(null)
      const [notice, setNotice] = React.useState(null)
      const [tab, setTab] = React.useState('experts')
      const [query, setQuery] = React.useState('')
      const [direction, setDirection] = React.useState('all')
      const [dialog, setDialog] = React.useState(null)
      const [deleteBusy, setDeleteBusy] = React.useState(false)
      const [toggleBusy, setToggleBusy] = React.useState(null)
      const [suggestionBusy, setSuggestionBusy] = React.useState(null)
      const [selectedIds, setSelectedIds] = React.useState(() => new Set())

      const load = React.useCallback(async () => {
        setStatus('loading')
        setLoadError(null)
        try {
          const value = await api.call('state')
          setData(value)
          setStatus('ready')
        } catch (failure) {
          setLoadError(failure instanceof Error ? failure.message : String(failure))
          setStatus('error')
        }
      }, [api])

      React.useEffect(() => { void load() }, [load])

      async function toggleEntry(kind, entry, enabled) {
        const token = `${kind}:${entry.id}`
        if (toggleBusy !== null) return
        setToggleBusy(token)
        setNotice(null)
        try {
          const next = await api.call('selectable.set', { kind, id: entry.id, enabled })
          setData(next)
          setStatus('ready')
          catalogBus.bump()
          if (enabled && kind === 'group') {
            setNotice({ kind: 'success', text: t('notice.groupEnabled') })
          } else if (!enabled && kind === 'group') {
            setNotice({ kind: 'success', text: t('notice.groupDisabled') })
          }
        } catch (failure) {
          setNotice({ kind: 'error', text: failure instanceof Error ? failure.message : String(failure) })
        } finally {
          setToggleBusy(null)
        }
      }

      async function handleSuggestion(action, suggestion) {
        if (suggestionBusy !== null) return
        setSuggestionBusy(suggestion.id)
        setNotice(null)
        try {
          const next = await api.call(action === 'accept' ? 'suggestion.accept' : 'suggestion.dismiss', { id: suggestion.id })
          setData(next)
          setStatus('ready')
          setNotice({
            kind: 'success',
            text: t(action === 'accept'
              ? (suggestion.kind === 'team'
                ? 'suggestions.createdTeam'
                : (suggestion.groupName ? 'suggestions.createdExpertGroup' : 'suggestions.createdExpert'))
              : 'suggestions.dismissed'),
          })
          catalogBus.bump()
        } catch (failure) {
          setNotice({ kind: 'error', text: failure instanceof Error ? failure.message : String(failure) })
        } finally {
          setSuggestionBusy(null)
        }
      }

      React.useEffect(() => {
        if (notice === null) return undefined
        const timer = setTimeout(() => { setNotice(null) }, 4200)
        return () => { clearTimeout(timer) }
      }, [notice])

      const experts = data?.experts ?? []
      const groups = data?.groups ?? []
      const suggestions = data?.suggestions ?? []
      const directions = data?.directions ?? []
      const groupsByExpert = React.useMemo(() => {
        const map = new Map()
        for (const group of groups) {
          for (const id of group.expertIds) {
            const list = map.get(id) ?? []
            list.push(group)
            map.set(id, list)
          }
        }
        return map
      }, [groups])

      const directionStats = React.useMemo(() => {
        const counts = new Map()
        const labels = new Map()
        for (const expert of experts) {
          const key = directionKey(expert.direction)
          counts.set(key, (counts.get(key) ?? 0) + 1)
          if (!labels.has(key)) labels.set(key, directionLabel(expert.direction))
        }
        return [...counts.entries()]
          .map(([value, count]) => ({ value, label: labels.get(value) || value, count }))
          .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, 'ru'))
      }, [experts])

      const filteredExperts = React.useMemo(
        () =>
          experts.filter(
            (expert) =>
              (direction === 'all' || directionKey(expert.direction) === direction) &&
              matches(query, expert.name, expert.direction, expert.description),
          ),
        [experts, direction, query],
      )

      const filteredGroups = React.useMemo(() => {
        if (query.trim() === '') return groups
        return groups.filter((group) => {
          if (matches(query, group.name, group.description)) return true
          return group.expertIds.some((id) => {
            const expert = experts.find((entry) => entry.id === id)
            return expert !== undefined && matches(query, expert.name, expert.direction)
          })
        })
      }, [groups, experts, query])

      const hasFilters = query.trim() !== '' || direction !== 'all'

      function clearFilters() {
        setQuery('')
        setDirection('all')
      }

      function switchTab(next) {
        setTab(next)
        setQuery('')
        setDirection('all')
      }

      function toggleSelect(id) {
        setSelectedIds((current) => {
          const next = new Set(current)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      function clearSelection() {
        setSelectedIds(new Set())
      }

      function selectVisible() {
        setSelectedIds((current) => {
          const next = new Set(current)
          for (const expert of filteredExperts) next.add(expert.id)
          return next
        })
      }

      async function bulkSetEnabled(enabled) {
        if (selectedIds.size === 0 || toggleBusy !== null) return
        setToggleBusy('bulk')
        setNotice(null)
        const count = selectedIds.size
        try {
          let next = data
          for (const id of selectedIds) {
            next = await api.call('selectable.set', { kind: 'expert', id, enabled })
          }
          if (next !== null && typeof next === 'object') setData(next)
          setStatus('ready')
          catalogBus.bump()
          setNotice({ kind: 'success', text: t(enabled ? 'notice.bulkEnabled' : 'notice.bulkDisabled', { n: count }) })
          clearSelection()
        } catch (failure) {
          setNotice({ kind: 'error', text: failure instanceof Error ? failure.message : String(failure) })
        } finally {
          setToggleBusy(null)
        }
      }

      function createGroupFromSelection() {
        if (selectedIds.size === 0) return
        setDialog({ kind: 'group', mode: 'new', target: { expertIds: [...selectedIds] } })
      }

      React.useEffect(() => {
        if (data === null) return
        const known = new Set(data.experts.map((expert) => expert.id))
        setSelectedIds((current) => {
          const next = new Set([...current].filter((id) => known.has(id)))
          return next.size === current.size ? current : next
        })
      }, [data])

      function saved(nextData, message) {
        if (nextData !== null && typeof nextData === 'object' && Array.isArray(nextData.experts)) {
          setData(nextData)
          setStatus('ready')
          catalogBus.bump()
        }
        setDialog(null)
        clearSelection()
        setNotice({ kind: 'success', text: message })
      }

      async function confirmDelete() {
        if (dialog === null) return
        setDeleteBusy(true)
        try {
          if (dialog.kind === 'confirm-expert') {
            const nextData = await api.call('expert.delete', { id: dialog.target.id })
            setData(nextData)
            setNotice({ kind: 'success', text: t('notice.expertDeleted') })
          } else {
            const nextData = await api.call('group.delete', { id: dialog.target.id })
            setData(nextData)
            setNotice({ kind: 'success', text: t('notice.groupDeleted') })
          }
          catalogBus.bump()
          setDialog(null)
        } catch (failure) {
          setDialog(null)
          setNotice({ kind: 'error', text: failure instanceof Error ? failure.message : String(failure) })
        } finally {
          setDeleteBusy(false)
        }
      }

      const addButton = tab === 'experts'
        ? h(
            'button',
            { type: 'button', className: 'dx-btn dx-btn-primary', onClick: () => { setDialog({ kind: 'expert', mode: 'new' }) } },
            Glyph('plus', 14),
            t('action.addExpert'),
          )
        : h(
            'button',
            { type: 'button', className: 'dx-btn dx-btn-primary', onClick: () => { setDialog({ kind: 'group', mode: 'new' }) } },
            Glyph('plus', 14),
            t('action.addGroup'),
          )

      const toolbar = h(
        'div',
        { className: 'dx-toolbar' },
        h(
          'div',
          { className: 'dx-search', role: 'search' },
          Glyph('search', 14),
          h('input', {
            type: 'search',
            value: query,
            placeholder: t(tab === 'experts' ? 'search.placeholder' : 'search.groupPlaceholder'),
            'aria-label': t(tab === 'experts' ? 'search.placeholder' : 'search.groupPlaceholder'),
            onChange: (event) => { setQuery(event.target.value) },
          }),
        ),
        tab === 'experts'
          ? h(
              React.Fragment,
              null,
              h(
                'button',
                {
                  type: 'button',
                  className: 'dx-chip',
                  'data-active': direction === 'all' ? 'true' : 'false',
                  onClick: () => { setDirection('all') },
                },
                t('filter.all'),
                h('span', { className: 'dx-chip-count' }, experts.length),
              ),
              directionStats.map((entry) =>
                h(
                  'button',
                  {
                    key: entry.value,
                    type: 'button',
                    className: 'dx-chip',
                    'data-active': direction === entry.value ? 'true' : 'false',
                    onClick: () => { setDirection(entry.value) },
                  },
                  entry.label || t('direction.unknown'),
                  h('span', { className: 'dx-chip-count' }, entry.count),
                ),
              ),
            )
          : null,
        hasFilters
          ? h('button', { type: 'button', className: 'dx-link', onClick: clearFilters }, t('action.clearFilters'))
          : null,
        tab === 'experts' && filteredExperts.length > 0
          ? h('button', { type: 'button', className: 'dx-link', onClick: selectVisible }, t('select.all'))
          : null,
      )

      let body = null
      if (status === 'loading' && data === null) {
        body = h('div', { className: 'dx-loading' }, h('span', { className: 'dx-spinner' }), t('loading'))
      } else if (status === 'error' && data === null) {
        body = h(
          'div',
          { className: 'dx-empty' },
          h('span', { className: 'dx-empty-icon' }, Glyph('warning', 22)),
          h('p', { className: 'dx-empty-title' }, t('error.loadTitle')),
          h('p', { className: 'dx-empty-body' }, loadError ?? t('error.connection')),
          h('div', { className: 'dx-empty-actions' }, h('button', { type: 'button', className: 'dx-btn dx-btn-secondary', onClick: () => { void load() } }, t('action.retry'))),
        )
      } else if (tab === 'experts') {
        if (experts.length === 0) {
          body = h(
            'div',
            { className: 'dx-empty' },
            h('span', { className: 'dx-empty-icon' }, Glyph('users', 22)),
            h('p', { className: 'dx-empty-title' }, t('empty.experts.title')),
            h('p', { className: 'dx-empty-body' }, t('empty.experts.body')),
            h(
              'div',
              { className: 'dx-empty-actions' },
              h('button', { type: 'button', className: 'dx-btn dx-btn-primary', onClick: () => { setDialog({ kind: 'expert', mode: 'new' }) } }, Glyph('plus', 14), t('action.addExpert')),
            ),
          )
        } else if (filteredExperts.length === 0) {
          body = h(
            'div',
            { className: 'dx-empty' },
            h('span', { className: 'dx-empty-icon' }, Glyph('search', 22)),
            h('p', { className: 'dx-empty-title' }, t('empty.search.title')),
            h('p', { className: 'dx-empty-body' }, t('empty.search.body')),
            h('div', { className: 'dx-empty-actions' }, h('button', { type: 'button', className: 'dx-btn dx-btn-secondary', onClick: clearFilters }, t('action.clearFilters'))),
          )
        } else {
          body = h(
            'div',
            { className: 'dx-grid' },
            filteredExperts.map((expert) =>
              h(ExpertCard, {
                key: expert.id,
                expert,
                groups: groupsByExpert.get(expert.id) ?? [],
                t,
                busy: toggleBusy === `expert:${expert.id}`,
                selected: selectedIds.has(expert.id),
                onSelect: toggleSelect,
                onToggle: (entry, enabled) => { void toggleEntry('expert', entry, enabled) },
                onEdit: (entry) => { setDialog({ kind: 'expert', mode: 'edit', target: entry }) },
                onDelete: (entry) => { setDialog({ kind: 'confirm-expert', target: entry }) },
              }),
            ),
          )
        }
      } else if (groups.length === 0) {
        body = h(
          'div',
          { className: 'dx-empty' },
          h('span', { className: 'dx-empty-icon' }, Glyph('users', 22)),
          h('p', { className: 'dx-empty-title' }, t('empty.groups.title')),
          h('p', { className: 'dx-empty-body' }, t('empty.groups.body')),
          h(
            'div',
            { className: 'dx-empty-actions' },
            h('button', { type: 'button', className: 'dx-btn dx-btn-primary', onClick: () => { setDialog({ kind: 'group', mode: 'new' }) } }, Glyph('plus', 14), t('action.addGroup')),
          ),
        )
      } else if (filteredGroups.length === 0) {
        body = h(
          'div',
          { className: 'dx-empty' },
          h('span', { className: 'dx-empty-icon' }, Glyph('search', 22)),
          h('p', { className: 'dx-empty-title' }, t('empty.search.title')),
          h('p', { className: 'dx-empty-body' }, t('empty.search.body')),
          h('div', { className: 'dx-empty-actions' }, h('button', { type: 'button', className: 'dx-btn dx-btn-secondary', onClick: clearFilters }, t('action.clearFilters'))),
        )
      } else {
        const byId = new Map(experts.map((expert) => [expert.id, expert]))
        body = h(
          'div',
          { className: 'dx-grid' },
          filteredGroups.map((group) =>
            h(GroupCard, {
              key: group.id,
              group,
              members: group.expertIds.map((id) => byId.get(id)).filter(Boolean),
              t,
              busy: toggleBusy === `group:${group.id}`,
              onToggle: (entry, enabled) => { void toggleEntry('group', entry, enabled) },
              onEdit: (entry) => { setDialog({ kind: 'group', mode: 'edit', target: entry }) },
              onDelete: (entry) => { setDialog({ kind: 'confirm-group', target: entry }) },
            }),
          ),
        )
      }

      return h(
        'div',
        { className: 'dx-root', 'data-dsh-experts-view': '' },
        h(
          'div',
          { className: 'dx-scroll' },
          h(
            'header',
            { className: 'dx-head' },
            h(
              'div',
              { className: 'dx-head-main' },
              h(
                'div',
                { className: 'dx-title-row' },
                h('span', { className: 'dx-title-mark' }, h(PanelIcon, { size: 18 })),
                h('h1', { className: 'dx-title' }, t('panel.title')),
              ),
              h('p', { className: 'dx-subtitle' }, t('panel.subtitle')),
            ),
            h(
              'div',
              { className: 'dx-head-actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dx-iconbtn',
                  title: t('action.refresh'),
                  'aria-label': t('action.refresh'),
                  onClick: () => { void load() },
                  disabled: status === 'loading',
                },
                Glyph('refresh', 16),
              ),
              addButton,
            ),
          ),
          suggestions.length === 0
            ? null
            : h(
                'section',
                { className: 'dx-suggestions', 'aria-label': t('suggestions.title') },
                h(
                  'div',
                  { className: 'dx-suggestions-head' },
                  h('h2', { className: 'dx-suggestions-title' }, t('suggestions.title')),
                  h('p', { className: 'dx-suggestions-subtitle' }, t('suggestions.subtitle')),
                ),
                ...suggestions.map((suggestion) =>
                  h(
                    'article',
                    { className: 'dx-suggestion', key: suggestion.id, 'data-kind': suggestion.kind },
                    h(
                      'div',
                      { className: 'dx-suggestion-main' },
                      h('span', { className: 'dx-tag dx-tag-new' }, t(suggestion.kind === 'team' ? 'suggestions.team' : 'suggestions.expert')),
                      h('h3', { className: 'dx-suggestion-name' }, suggestion.name),
                      directionLabel(suggestion.direction) ? h('span', { className: 'dx-suggestion-meta' }, directionLabel(suggestion.direction)) : null,
                      suggestion.reason ? h('p', { className: 'dx-suggestion-reason' }, suggestion.reason) : null,
                      suggestion.groupName
                        ? h(
                            'div',
                            { className: 'dx-suggestion-group' },
                            h('span', { className: 'dx-tag' }, t('suggestions.groupTag')),
                            h('span', { className: 'dx-suggestion-meta' }, `«${suggestion.groupName}» — ${t('suggestions.groupAction')}`),
                          )
                        : null,
                      suggestion.groupReason
                        ? h('p', { className: 'dx-suggestion-reason' }, suggestion.groupReason)
                        : null,
                      suggestion.groupName && suggestion.groupDescription
                        ? h(
                            'details',
                            { className: 'dx-suggestion-details' },
                            h('summary', null, t('suggestions.groupPreview')),
                            h('p', { className: 'dx-suggestion-reason' }, suggestion.groupDescription),
                          )
                        : null,
                    ),
                    h(
                      'div',
                      { className: 'dx-suggestion-actions' },
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dx-btn dx-btn-primary',
                          disabled: suggestionBusy !== null,
                          onClick: () => { void handleSuggestion('accept', suggestion) },
                        },
                        t('suggestions.create'),
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'dx-link',
                          disabled: suggestionBusy !== null,
                          onClick: () => { void handleSuggestion('dismiss', suggestion) },
                        },
                        t('suggestions.dismiss'),
                      ),
                    ),
                  ),
                ),
              ),
          notice === null
            ? null
            : h(
                'div',
                { className: 'dx-notice', 'data-kind': notice.kind, role: 'status', 'aria-live': 'polite' },
                Glyph(notice.kind === 'error' ? 'warning' : 'check', 14),
                h('span', null, notice.text),
                h('span', { className: 'dx-notice-spacer' }),
                h('button', { type: 'button', className: 'dx-link', onClick: () => { setNotice(null) } }, t('action.dismiss')),
              ),
          h(
            'div',
            { className: 'dx-tabs', role: 'tablist', 'aria-label': t('panel.title') },
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                id: 'dx-tab-experts',
                className: 'dx-tab',
                'data-active': tab === 'experts' ? 'true' : 'false',
                'aria-selected': tab === 'experts',
                'aria-controls': 'dx-tabpanel',
                onClick: () => { switchTab('experts') },
              },
              t('tab.experts'),
              h('span', { className: 'dx-tab-count' }, experts.length),
            ),
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                id: 'dx-tab-groups',
                className: 'dx-tab',
                'data-active': tab === 'groups' ? 'true' : 'false',
                'aria-selected': tab === 'groups',
                'aria-controls': 'dx-tabpanel',
                onClick: () => { switchTab('groups') },
              },
              t('tab.groups'),
              h('span', { className: 'dx-tab-count' }, groups.length),
            ),
          ),
          toolbar,
          h(
            'div',
            {
              className: 'dx-body',
              id: 'dx-tabpanel',
              role: 'tabpanel',
              'aria-labelledby': tab === 'experts' ? 'dx-tab-experts' : 'dx-tab-groups',
              'aria-busy': status === 'loading',
            },
            body,
          ),
        ),
        selectedIds.size === 0 || tab !== 'experts'
          ? null
          : h(
              'div',
              { className: 'dx-selection-bar', role: 'region', 'aria-label': t('select.count', { n: selectedIds.size }) },
              h('span', { className: 'dx-selection-count' }, t('select.count', { n: selectedIds.size })),
              h(
                'div',
                { className: 'dx-selection-actions' },
                h('button', { type: 'button', className: 'dx-btn dx-btn-secondary', onClick: () => { void bulkSetEnabled(true) }, disabled: toggleBusy !== null }, t('select.enable')),
                h('button', { type: 'button', className: 'dx-btn dx-btn-secondary', onClick: () => { void bulkSetEnabled(false) }, disabled: toggleBusy !== null }, t('select.disable')),
                h('button', { type: 'button', className: 'dx-btn dx-btn-primary', onClick: createGroupFromSelection, disabled: toggleBusy !== null }, t('select.group')),
                h('button', { type: 'button', className: 'dx-link', onClick: clearSelection }, t('select.clear')),
              ),
            ),
        dialog === null
          ? null
          : dialog.kind === 'expert'
            ? h(ExpertDialog, {
                mode: dialog.mode,
                initial: dialog.target
                  ? { ...dialog.target, limit: data?.limits?.description ?? 12000 }
                  : { limit: data?.limits?.description ?? 12000 },
                directions,
                api,
                t,
                onClose: () => { setDialog(null) },
                onSaved: saved,
              })
            : dialog.kind === 'group'
              ? h(GroupDialog, {
                  mode: dialog.mode,
                  initial: dialog.target,
                  experts,
                  api,
                  limit: data?.limits?.groupDescription ?? 12000,
                  t,
                  onClose: () => { setDialog(null) },
                  onSaved: saved,
                })
              : h(ConfirmDialog, {
                  title: dialog.kind === 'confirm-expert' ? t('confirm.deleteExpertTitle') : t('confirm.deleteGroupTitle'),
                  body:
                    dialog.kind === 'confirm-expert'
                      ? t('confirm.deleteExpertBody', { name: dialog.target.name })
                      : t('confirm.deleteGroupBody', { name: dialog.target.name }),
                  confirmLabel: t('confirm.delete'),
                  onCancel: () => { setDialog(null) },
                  onConfirm: () => { void confirmDelete() },
                  busy: deleteBusy,
                  t,
                }),
      )
    }

    return {
      inject: ['slots', 'locale'],
      /**
       * @param {any} ctx client root context.
       */
      apply(ctx) {
        const t = bindCopy(ctx)
        const api = createApi()
        clientCtx = ctx

        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.dataset.plugin = 'dsh_experts_plgn'
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => { tag.remove() }
        }, 'dsh_experts_plgn: page styles')

        ctx.effect(
          () =>
            ctx.slots.inject('sidebar.panellist', () =>
              ctx.slots.register(
                {
                  name: 'sidebar.panellist',
                  id: PANEL_ID,
                  order: PANEL_ORDER,
                  label: () => t('panel.label'),
                },
                PanelIcon,
              ),
            ),
          'dsh_experts_plgn: sidebar entry',
        )

        ctx.effect(
          () =>
            ctx.slots.inject('main', () =>
              ctx.slots.register(
                { name: 'main', key: PANEL_ID },
                () => h(ExpertsPage, { t, api }),
              ),
            ),
          'dsh_experts_plgn: main page',
        )

        // Composer seat immediately before the model selector: the current
        // session's role button, labelled «Эксперты» until a role is chosen.
        ctx.effect(
          () =>
            ctx.slots.inject('conversation.input.right', () =>
              ctx.slots.register(
                { name: 'conversation.input.right', id: 'experts-role', order: 10 },
                (props) => h(ComposerRoleButton, { sessionId: props?.sessionId, api, t }),
              ),
            ),
          'dsh_experts_plgn: composer role button',

        )

        // Transient executor notifications, portalled out of the composer:
        // nothing persistent is added to the layout below the input.
        ctx.effect(
          () =>
            ctx.slots.inject('conversation.input.overlay', () =>
              ctx.slots.register(
                { name: 'conversation.input.overlay', id: 'experts-notices', order: 5 },
                (props) => h(ExecutorsToast, { sessionId: props?.sessionId, api, t }),
              ),
            ),
          'dsh_experts_plgn: executor notifications',
        )

        // Attribution inside the conversation: every experts call that moves
        // the work renders a card naming the expert and its subagent.
        ctx.effect(
          () =>
            ctx.slots.inject('tool.call.toolview', () =>
              ctx.slots.register(
                { name: 'tool.call.toolview', key: 'experts' },
                (props) => h(ExpertsToolCard, { props, t }),
              ),
            ),
          'dsh_experts_plgn: expert tool card',
        )

        // Settings → Experts: which catalog entries the composer offers.
        ctx.effect(
          () =>
            ctx.slots.inject('settings.section', () =>
              ctx.slots.register(
                {
                  name: 'settings.section',
                  id: PANEL_ID,
                  order: 40,
                  label: () => t('settings.label'),
                },
                (props) => h(SettingsRolesPage, {
                  t,
                  api,
                  openCatalog: () => {
                    try {
                      if (typeof props?.close === 'function') props.close()
                    } catch {
                      // the shell owns settings visibility; a failed close is harmless
                    }
                    const layout = ctx.get('layout')
                    if (layout !== undefined && layout !== null && typeof layout.selectPanel === 'function') {
                      layout.selectPanel(PANEL_ID)
                    }
                  },
                }),
              ),
            ),
          'dsh_experts_plgn: settings section',
        )
      },
    }
  },
})
