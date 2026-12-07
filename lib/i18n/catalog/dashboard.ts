export type DashboardBookingsSection = {
  title: string;
  totalTemplate: string;
  addBooking: string;
  filterAll: string;
  filterConfirmed: string;
  filterPending: string;
  filterCancelled: string;
  searchPlaceholder: string;
  colClient: string;
  colService: string;
  colStaff: string;
  colDateTime: string;
  colStatus: string;
  colPrice: string;
  colAction: string;
  noBookings: string;
  view: string;
  show: string;
  ofResultsTemplate: string;
  statusConfirmed: string;
  statusPending: string;
  statusCancelled: string;
  minShort: string;
};

export type DashboardCustomersSection = {
  title: string;
  totalCustomers: string;
  allTime: string;
  newThisMonth: string;
  growthVsLastMonth: string;
  averageSpend: string;
  perCustomer: string;
  tabAll: string;
  tabVip: string;
  tabNew: string;
  tabNewSuffix: string;
  tabAtRisk: string;
  tabAtRiskSuffix: string;
  emptyNoClientsTitle: string;
  emptyNoClientsBody: string;
  addFirstBooking: string;
  setupBookingSite: string;
  emptyFilter: string;
  colClient: string;
  colContact: string;
  colVisits: string;
  colLastVisit: string;
  colTotalSpent: string;
  colStatus: string;
  colAction: string;
  view: string;
  visitsTemplate: string;
  visitsSubline: string;
  bookingsWord: string;
  showingRangeTemplate: string;
  viewHistory: string;
  growthLineTemplate: string;
  statusVip: string;
  statusRegular: string;
  statusNew: string;
  statusAtRisk: string;
  today: string;
  oneDayAgo: string;
  daysAgoTemplate: string;
  searchPlaceholder: string;
  colNoShows: string;
  colNext: string;
  clientSinceTemplate: string;
  newBooking: string;
  editClient: string;
  moreActions: string;
  emailLabel: string;
  phoneLabel: string;
  birthdayLabel: string;
  clientInfoLabel: string;
  clientInfoPlaceholder: string;
  emailInvalid: string;
  emailTakenTemplate: string;
  phoneInvalid: string;
  statVisits: string;
  statNoShows: string;
  statCancellations: string;
  statSpent: string;
  statAverage: string;
  statNext: string;
  noNext: string;
  bookingHistory: string;
  statusCompleted: string;
  statusNoShow: string;
  statusCancelled: string;
  statusUpcoming: string;
  statusPending: string;
  notesCountOne: string;
  notesCountMany: string;
  pinNote: string;
  unpinNote: string;
  pinned: string;
  edited: string;
  noteCounterTemplate: string;
  deleteNoteConfirm: string;
  viewClient: string;
  notesTitle: string;
  addNote: string;
  noteBody: string;
  noteForVisit: string;
  noteForService: string;
  noteNone: string;
  saveNote: string;
  editNote: string;
  deleteNote: string;
  authorOwner: string;
  showAll: string;
  showLess: string;
  addNoteForVisit: string;
  contactTitle: string;
  saveContact: string;
  visitHistory: string;
  noVisits: string;
  noNotes: string;
  exportData: string;
  deleteClient: string;
  deleteClientConfirm: string;
  deleteClientHelp: string;
  optional: string;
  cancel: string;
  backToClients: string;
};

export type DashboardReportsSection = {
  loading: string;
  loadFailed: string;
  genericError: string;
  title: string;
  subtitle: string;
  completeAllTemplate: string;
  finalizing: string;
  statToday: string;
  statWeek: string;
  statMonth: string;
  completedAppointmentsOne: string;
  completedAppointmentsMany: string;
  todayAppointmentsTitle: string;
  todayAppointmentsHint: string;
  allDone: string;
  emptyTodayTitle: string;
  emptyTodayBody: string;
  minShort: string;
  statusCompleted: string;
  statusNoShow: string;
  statusCancelled: string;
  done: string;
  noShow: string;
  explainer: string;
};

export type DashboardChromeSection = {
  closeNavMenu: string;
  openNavMenu: string;
  planLineTemplate: string;
};

export type DashboardCreditManagementSection = {
  nextAction: string;
};

export type DashboardSection = {
  bookings: DashboardBookingsSection;
  customers: DashboardCustomersSection;
  reports: DashboardReportsSection;
  chrome: DashboardChromeSection;
  creditManagement: DashboardCreditManagementSection;
  scheduling: DashboardSchedulingSection;
};

export type DashboardSchedulingSection = {
  slotIntervalLabel: string;
  slotIntervalHelp: string;
  slot15: string;
  slot30: string;
  slot60: string;
  slotSameAsService: string;
  bufferLabel: string;
  bufferHint: string;
  skipBuffer: string;
  skipBufferHelp: string;
};

export const dashboardEn: DashboardSection = {
  bookings: {
    title: "Bookings",
    totalTemplate: "{n} Total",
    addBooking: "Add Booking",
    filterAll: "All",
    filterConfirmed: "Confirmed",
    filterPending: "Pending",
    filterCancelled: "Cancelled",
    searchPlaceholder: "Search client, service...",
    colClient: "Client",
    colService: "Service",
    colStaff: "Staff",
    colDateTime: "Date & Time",
    colStatus: "Status",
    colPrice: "Price",
    colAction: "Action",
    noBookings: "No bookings found.",
    view: "View",
    show: "Show",
    ofResultsTemplate: "of {n} results",
    statusConfirmed: "Confirmed",
    statusPending: "Pending",
    statusCancelled: "Cancelled",
    minShort: "{n} min",
  },
  customers: {
    title: "Customers",
    totalCustomers: "Total Customers",
    allTime: "All time",
    newThisMonth: "New This Month",
    growthVsLastMonth: "vs last month",
    averageSpend: "Average Spend",
    perCustomer: "Per customer",
    tabAll: "All Customers",
    tabVip: "VIP",
    tabNew: "New",
    tabNewSuffix: "",
    tabAtRisk: "At Risk",
    tabAtRiskSuffix: "(60+ days)",
    emptyNoClientsTitle: "No clients yet",
    emptyNoClientsBody:
      "Clients appear here automatically when they book through your website. You can also add bookings manually to start building your client history.",
    addFirstBooking: "+ Add first booking",
    setupBookingSite: "Set up booking site →",
    emptyFilter: "No clients match this filter.",
    colClient: "Client",
    colContact: "Contact",
    colVisits: "Visits",
    colLastVisit: "Last Visit",
    colTotalSpent: "Total Spent",
    colStatus: "Status",
    colAction: "Action",
    view: "View",
    visitsTemplate: "{n} visits",
    visitsSubline: "total visits",
    bookingsWord: "bookings",
    showingRangeTemplate: "Showing {from}–{to} of {total} customers",
    viewHistory: "View History",
    growthLineTemplate: "{arrow} {n}% {vs}",
    statusVip: "VIP",
    statusRegular: "Regular",
    statusNew: "New",
    statusAtRisk: "At Risk",
    today: "Today",
    oneDayAgo: "1 day ago",
    daysAgoTemplate: "{n} days ago",
    searchPlaceholder: "Search name, email, or phone",
    colNoShows: "No-shows",
    colNext: "Next appointment",
    clientSinceTemplate: "Client since {when}",
    newBooking: "New booking",
    editClient: "Edit",
    moreActions: "More actions",
    emailLabel: "Email",
    phoneLabel: "Phone",
    birthdayLabel: "Birthday",
    clientInfoLabel: "Client info",
    clientInfoPlaceholder: "e.g. prefers afternoons",
    emailInvalid: "Enter a valid email address.",
    emailTakenTemplate: "This email belongs to {name}",
    phoneInvalid: "Enter a valid phone number.",
    statVisits: "Visits",
    statNoShows: "No-shows",
    statCancellations: "Cancellations",
    statSpent: "Total spent",
    statAverage: "Average spend",
    statNext: "Next appointment",
    noNext: "None scheduled",
    bookingHistory: "Booking history",
    statusCompleted: "Completed",
    statusNoShow: "No-show",
    statusCancelled: "Cancelled",
    statusUpcoming: "Upcoming",
    statusPending: "Pending",
    notesCountOne: "{n} note",
    notesCountMany: "{n} notes",
    pinNote: "Pin",
    unpinNote: "Unpin",
    pinned: "Pinned",
    edited: "edited",
    noteCounterTemplate: "{n}/5000",
    deleteNoteConfirm: "Delete this note?",
    viewClient: "View client",
    notesTitle: "Notes",
    addNote: "Add note",
    noteBody: "Note",
    noteForVisit: "For visit",
    noteForService: "For service",
    noteNone: "None",
    saveNote: "Save note",
    editNote: "Edit",
    deleteNote: "Delete",
    authorOwner: "Owner",
    showAll: "Show all",
    showLess: "Show less",
    addNoteForVisit: "Add note for this visit",
    contactTitle: "Contact details",
    saveContact: "Save contact",
    visitHistory: "Visit history",
    noVisits: "No visits yet.",
    noNotes:
      "No notes yet. Add treatment details, preferences or anything to remember for the next visit.",
    exportData: "Export data",
    deleteClient: "Delete client",
    deleteClientConfirm: "Delete this client and their notes? Bookings stay on the calendar with the name removed.",
    deleteClientHelp: "Notes can contain health details. Export and delete include those notes.",
    optional: "Optional",
    cancel: "Cancel",
    backToClients: "All clients",
  },
  reports: {
    loading: "Loading revenue data…",
    loadFailed: "Failed to load revenue data",
    genericError: "Something went wrong.",
    title: "Revenue & Day Overview",
    subtitle: "Finalize today's appointments and track your earnings.",
    completeAllTemplate: "✓ Complete all {n} remaining",
    finalizing: "Finalizing…",
    statToday: "Today",
    statWeek: "This week",
    statMonth: "This month",
    completedAppointmentsOne: "{n} completed appointment",
    completedAppointmentsMany: "{n} completed appointments",
    todayAppointmentsTitle: "Today's appointments",
    todayAppointmentsHint:
      "Mark each appointment when the client is done or didn't show up.",
    allDone: "All done ✓",
    emptyTodayTitle: "No appointments scheduled for today",
    emptyTodayBody:
      "Once clients book appointments, they will appear here so you can finalize them at the end of the day.",
    minShort: "{n} min",
    statusCompleted: "✓ Completed",
    statusNoShow: "No-show",
    statusCancelled: "Cancelled",
    done: "✓ Done",
    noShow: "No-show",
    explainer:
      "How it works: Mark appointments as Done when the client has received their service and paid. Mark No-show if they didn't arrive. Only completed appointments count toward your revenue totals. Revenue numbers refresh automatically after bulk finalize.",
  },
  chrome: {
    closeNavMenu: "Close navigation menu",
    openNavMenu: "Open navigation menu",
    planLineTemplate: "{tier} Plan",
  },
  creditManagement: {
    nextAction: "Next action",
  },
  scheduling: {
    slotIntervalLabel: "Start times every",
    slotIntervalHelp:
      "How often a new appointment can start. It still lasts the full service length.",
    slot15: "15 min",
    slot30: "30 min",
    slot60: "60 min",
    slotSameAsService: "Same as service length",
    bufferLabel: "Buffer after appointment (minutes)",
    bufferHint:
      "Blocked in your calendar for cleaning/prep; not shown to clients.",
    skipBuffer: "Skip the buffer for this booking",
    skipBufferHelp:
      "This appointment may sit in another appointment's buffer. Real overlaps stay blocked.",
  },
};

export const dashboardNl: DashboardSection = {
  bookings: {
    title: "Afspraken",
    totalTemplate: "{n} totaal",
    addBooking: "Afspraak toevoegen",
    filterAll: "Alle",
    filterConfirmed: "Bevestigd",
    filterPending: "In afwachting",
    filterCancelled: "Geannuleerd",
    searchPlaceholder: "Zoek klant, dienst...",
    colClient: "Klant",
    colService: "Dienst",
    colStaff: "Medewerker",
    colDateTime: "Datum & tijd",
    colStatus: "Status",
    colPrice: "Prijs",
    colAction: "Actie",
    noBookings: "Geen afspraken gevonden.",
    view: "Bekijk",
    show: "Toon",
    ofResultsTemplate: "van {n} resultaten",
    statusConfirmed: "Bevestigd",
    statusPending: "In afwachting",
    statusCancelled: "Geannuleerd",
    minShort: "{n} min",
  },
  customers: {
    title: "Klanten",
    totalCustomers: "Totaal klanten",
    allTime: "Volledige periode",
    newThisMonth: "Nieuw deze maand",
    growthVsLastMonth: "t.o.v. vorige maand",
    averageSpend: "Gemiddelde besteding",
    perCustomer: "Per klant",
    tabAll: "Alle klanten",
    tabVip: "VIP",
    tabNew: "Nieuw",
    tabNewSuffix: "",
    tabAtRisk: "Risico",
    tabAtRiskSuffix: "(60+ dagen)",
    emptyNoClientsTitle: "Nog geen klanten",
    emptyNoClientsBody:
      "Klanten verschijnen hier automatisch wanneer ze via je website boeken. Je kunt ook handmatig afspraken toevoegen om je klantgeschiedenis op te bouwen.",
    addFirstBooking: "+ Eerste afspraak toevoegen",
    setupBookingSite: "Boekingssite instellen →",
    emptyFilter: "Geen klanten voor dit filter.",
    colClient: "Klant",
    colContact: "Contact",
    colVisits: "Bezoeken",
    colLastVisit: "Laatste bezoek",
    colTotalSpent: "Totaal besteed",
    colStatus: "Status",
    colAction: "Actie",
    view: "Bekijk",
    visitsTemplate: "{n} bezoeken",
    visitsSubline: "bezoeken totaal",
    bookingsWord: "afspraken",
    showingRangeTemplate: "Toont {from}–{to} van {total} klanten",
    viewHistory: "Geschiedenis",
    growthLineTemplate: "{arrow} {n}% {vs}",
    statusVip: "VIP",
    statusRegular: "Regulier",
    statusNew: "Nieuw",
    statusAtRisk: "Risico",
    today: "Vandaag",
    oneDayAgo: "1 dag geleden",
    daysAgoTemplate: "{n} dagen geleden",
    searchPlaceholder: "Zoek op naam, e-mail of telefoon",
    colNoShows: "Niet verschenen",
    colNext: "Volgende afspraak",
    clientSinceTemplate: "Klant sinds {when}",
    newBooking: "Nieuwe afspraak",
    editClient: "Bewerken",
    moreActions: "Meer acties",
    emailLabel: "E-mail",
    phoneLabel: "Telefoon",
    birthdayLabel: "Verjaardag",
    clientInfoLabel: "Klantinfo",
    clientInfoPlaceholder: "bijv. liever in de middag",
    emailInvalid: "Vul een geldig e-mailadres in.",
    emailTakenTemplate: "Dit e-mailadres hoort bij {name}",
    phoneInvalid: "Vul een geldig telefoonnummer in.",
    statVisits: "Bezoeken",
    statNoShows: "Niet verschenen",
    statCancellations: "Annuleringen",
    statSpent: "Totaal besteed",
    statAverage: "Gemiddelde besteding",
    statNext: "Volgende afspraak",
    noNext: "Niets gepland",
    bookingHistory: "Afsprakengeschiedenis",
    statusCompleted: "Afgerond",
    statusNoShow: "Niet verschenen",
    statusCancelled: "Geannuleerd",
    statusUpcoming: "Gepland",
    statusPending: "In afwachting",
    notesCountOne: "{n} notitie",
    notesCountMany: "{n} notities",
    pinNote: "Vastzetten",
    unpinNote: "Losmaken",
    pinned: "Vastgezet",
    edited: "bewerkt",
    noteCounterTemplate: "{n}/5000",
    deleteNoteConfirm: "Deze notitie verwijderen?",
    viewClient: "Bekijk klant",
    notesTitle: "Notities",
    addNote: "Notitie toevoegen",
    noteBody: "Notitie",
    noteForVisit: "Bij bezoek",
    noteForService: "Bij dienst",
    noteNone: "Geen",
    saveNote: "Notitie opslaan",
    editNote: "Bewerken",
    deleteNote: "Verwijderen",
    authorOwner: "Eigenaar",
    showAll: "Alles tonen",
    showLess: "Minder tonen",
    addNoteForVisit: "Notitie voor dit bezoek",
    contactTitle: "Contactgegevens",
    saveContact: "Contact opslaan",
    visitHistory: "Bezoekgeschiedenis",
    noVisits: "Nog geen bezoeken.",
    noNotes:
      "Nog geen notities. Zet behandelgegevens, voorkeuren of iets om te onthouden bij het volgende bezoek.",
    exportData: "Gegevens exporteren",
    deleteClient: "Klant verwijderen",
    deleteClientConfirm: "Deze klant en de notities verwijderen? Afspraken blijven in de agenda staan, zonder naam.",
    deleteClientHelp: "Notities kunnen gezondheidsgegevens bevatten. Export en verwijderen nemen die notities mee.",
    optional: "Optioneel",
    cancel: "Annuleren",
    backToClients: "Alle klanten",
  },
  reports: {
    loading: "Omzetgegevens laden…",
    loadFailed: "Kon omzetgegevens niet laden",
    genericError: "Er is iets misgegaan.",
    title: "Omzet & dagoverzicht",
    subtitle: "Rond de afspraken van vandaag af en volg je omzet.",
    completeAllTemplate: "✓ Alle {n} resterende afronden",
    finalizing: "Bezig met afronden…",
    statToday: "Vandaag",
    statWeek: "Deze week",
    statMonth: "Deze maand",
    completedAppointmentsOne: "{n} voltooide afspraak",
    completedAppointmentsMany: "{n} voltooide afspraken",
    todayAppointmentsTitle: "Afspraken van vandaag",
    todayAppointmentsHint:
      "Markeer elke afspraak wanneer de klant klaar is of niet is verschenen.",
    allDone: "Alles af ✓",
    emptyTodayTitle: "Geen afspraken gepland voor vandaag",
    emptyTodayBody:
      "Zodra klanten boeken, verschijnen ze hier zodat je ze aan het eind van de dag kunt afronden.",
    minShort: "{n} min",
    statusCompleted: "✓ Voltooid",
    statusNoShow: "Niet verschenen",
    statusCancelled: "Geannuleerd",
    done: "✓ Klaar",
    noShow: "Niet verschenen",
    explainer:
      "Zo werkt het: markeer afspraken als Klaar wanneer de klant de behandeling heeft gehad en betaald. Markeer Niet verschenen als ze niet komen. Alleen voltooide afspraken tellen mee voor je omzet. Cijfers verversen automatisch na bulk afronden.",
  },
  chrome: {
    closeNavMenu: "Navigatiemenu sluiten",
    openNavMenu: "Navigatiemenu openen",
    planLineTemplate: "{tier}-abonnement",
  },
  creditManagement: {
    nextAction: "Volgende actie",
  },
  scheduling: {
    slotIntervalLabel: "Starttijden elke",
    slotIntervalHelp:
      "Hoe vaak een nieuwe afspraak mag starten. De afspraak duurt nog steeds de volle behandeltijd.",
    slot15: "15 min",
    slot30: "30 min",
    slot60: "60 min",
    slotSameAsService: "Zelfde als de duur van de dienst",
    bufferLabel: "Buffer na de afspraak (minuten)",
    bufferHint:
      "Geblokkeerd in je agenda voor schoonmaken of voorbereiding; niet zichtbaar voor klanten.",
    skipBuffer: "Buffer overslaan bij deze boeking",
    skipBufferHelp:
      "Deze afspraak mag in de buffer van een andere afspraak vallen. Echte overlapping blijft geblokkeerd.",
  },
};
