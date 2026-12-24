/**
 * finalSectionIconNames: what the Studio's section icon picker shows and
 * searches. The drawing for each key is in c/finalSectionIcon (drawings.js),
 * which respondents load; this file stays out of published forms.
 *
 * One line per icon: key | label | search words, under its topic.
 */
const TOPICS = [
    [
        'People',
        `
person | Person | you personal details name profile user applicant
people | People | team group household family guests attendees members
id_card | ID card | identity verification passport license badge
family | Family | parents children household relatives dependents
child | Child | kid minor son daughter dependent
baby | Baby | infant newborn birth nursery
marriage | Marriage | wedding rings spouse partner engagement
add_person | Add a person | invite new member register referral
community | Community | crowd group public neighbours society
senior | Senior | elderly older retirement pension aged care
account | Account | profile login user member
manager | Manager | supervisor boss leader executive tie
care | Care | caregiver kindness charity helping hand heart
gender | Gender | sex male female pronouns identity
hand | Raise a hand | volunteer participate palm
presenter | Speaker | presenter trainer teacher talk host
vip | VIP | special guest member loyalty star customer
eligibility | Eligibility | approved person qualified verified applicant
`
    ],
    [
        'Contact',
        `
mail | Email | contact message inbox
phone | Phone | contact call mobile number
chat | Messages | comments notes conversation contact preferences
map_pin | Address | location place where venue map
globe | World | country language international region website
link | Website | link url online social
mobile | Mobile | cell phone smartphone text sms
conversation | Conversation | chat discussion interview talk
at_sign | Username | at sign handle email social
send | Send | paper plane submit message
inbox | Inbox | requests incoming tray messages
megaphone | Announcement | megaphone marketing promotion news campaign
open_mail | Letter | opened mail correspondence newsletter
mailbox | Mailing address | mailbox postal post delivery
video_call | Video call | meeting online webinar camera virtual
microphone | Microphone | voice recording podcast audio speak
language | Language | translate translation interpreter speak
signpost | Directions | signpost where way route guidance
map | Map | area region territory plan
newspaper | News | newspaper press media article
share | Share | social network connect referral
`
    ],
    [
        'Money and orders',
        `
credit_card | Payment | card billing pay money checkout
money | Money | price cost budget amount income salary fee dollar currency
receipt | Invoice | receipt billing order summary expenses
cart | Order | shopping cart products purchase buy
tag | Product | price label item category discount
gift | Gift | donation reward offer present
truck | Delivery | shipping truck dispatch logistics
coins | Coins | change cash currency fees
wallet | Wallet | purse spending funds
savings | Savings | piggy bank deposit invest
cash | Cash | banknote bill note payment
growth | Growth | chart increase trend investment performance
statistics | Statistics | bar chart report data results
budget | Budget | pie chart share split allocation
calculator | Calculator | estimate quote sum math
discount | Discount | percent sale offer coupon rate
tax | Tax | return percent irs vat duty
shopping_bag | Shopping | bag purchase retail store
transfer | Transfer | exchange swap wire switch
refund | Refund | return money back reimbursement claim
donation | Donation | give charity fundraising pledge coin
valuables | Valuables | gem diamond jewelry assets luxury
premium | Premium | crown king top plan upgrade
package | Package | box parcel shipment goods moving
`
    ],
    [
        'Dates and events',
        `
calendar | Dates | calendar event schedule booking appointment availability
clock | Time | hours schedule duration when shift
trophy | Achievements | award prize winner competition
booking | Booking | calendar reservation appointment confirmed
alarm | Alarm | clock wake reminder early
deadline | Deadline | hourglass wait due time limit
stopwatch | Duration | stopwatch timer speed quick
history | History | past previous background log
birthday | Birthday | cake date of birth age party
balloon | Party | balloon celebration children event
celebration | Celebration | confetti popper congratulations
tickets | Tickets | admission entry concert show
invitation | Invitation | rsvp invite envelope wedding
seating | Seating | chair table place attendance
award | Award | medal recognition nomination winner
`
    ],
    [
        'Documents and work',
        `
briefcase | Work | job employment career experience role
building | Company | organization organisation business employer office account
document | Document | details file form record terms
attachment | Attachments | upload files paperclip documents
signature | Signature | sign agreement consent declaration
checklist | Checklist | tasks requirements steps review summary
folder | Folder | files case records category
clipboard | Clipboard | survey intake assessment notes
contract | Contract | agreement terms signed lease
approval | Approval | stamp authorize official seal
write | Write | pencil edit draft essay
note | Note | sticky memo comment reminder
legal | Legal | scales justice law fairness compliance
court | Court | gavel judge ruling auction dispute
target | Target | aim objective focus kpi
org_chart | Organization chart | structure hierarchy team departments organisation
presentation | Presentation | slides board pitch meeting
name_badge | Name badge | visitor staff attendee pass
resume | Resume | cv job application candidate experience
audit | Audit | inspect review investigate search document
cancellation | Cancellation | cancel reject void withdraw document
approved | Approved | accepted document signed off passed
`
    ],
    [
        'Health',
        `
heart | Health | wellbeing care medical favourite love
medical | Medical | first aid hospital doctor clinic emergency
stethoscope | Stethoscope | doctor checkup exam appointment
pill | Medication | pill tablet capsule medicine drugs
pill_bottle | Prescription | bottle pharmacy refill dosage
bandage | Injury | bandage wound plaster cut
syringe | Vaccination | syringe injection shot immunization
thermometer | Temperature | thermometer fever sick
vitals | Vital signs | heartbeat pulse monitor heart rate
tooth | Dental | tooth dentist teeth oral
eye | Vision | eye sight optical view
ear | Hearing | ear audio listen deaf
brain | Neurology | brain mind memory
lungs | Breathing | lungs respiratory asthma chest
bone | Bones | orthopedic fracture joint skeleton
blood | Blood | drop donor type test sample
microscope | Microscope | laboratory pathology analysis
test_tube | Lab test | tube sample result urine
wheelchair | Mobility | wheelchair disability disabled access
hospital_bed | Inpatient | hospital bed admission stay ward
hospital | Hospital | clinic building medical center
ambulance | Ambulance | emergency transport paramedic urgent
doctor | Doctor | physician nurse provider clinician
face_mask | Face mask | covid infection protection ppe
medical_record | Medical record | chart patient file history
first_aid | First aid | kit emergency supplies
mental_health | Mental health | mind wellbeing therapy counseling
weight | Weight | scale body mass height
smoking | Smoking | cigarette tobacco habits
glasses | Glasses | eyewear optician lenses reading
virus | Virus | infection disease illness covid flu
hygiene | Hygiene | soap sanitizer hand washing
x_ray | X-ray | scan imaging radiology ribs
`
    ],
    [
        'Safety and security',
        `
shield | Security | insurance protection privacy safe
lock | Privacy | account password secure confidential
alert | Important | warning emergency attention notice
access | Access | unlock open permission entry
key | Key | password entry rental lock credentials
fingerprint | Fingerprint | biometric identity touch
verified | Verified | shield check trusted protected
fire_extinguisher | Fire safety | extinguisher evacuation drill
hard_hat | Site safety | hard hat helmet construction ppe
siren | Emergency | siren police alarm urgent
not_allowed | Not allowed | prohibited ban exclude forbidden
rescue | Rescue | lifebuoy help lifeguard water safety
hazard | Hazard | danger chemical risk warning
exit | Exit | leave sign out offboarding
`
    ],
    [
        'Education',
        `
graduation | Education | school study degree training course student
book | Book | read manual guide policy
open_book | Reading | open book story literature
student | Student | pupil learner enrollment graduate
school | School | classroom campus academy
certificate | Certificate | diploma rosette qualification license
ruler | Measurements | ruler size dimensions length
backpack | Backpack | school bag gear pupil
science | Science | flask chemistry experiment lab
research | Research | atom physics study theory
math | Math | numbers arithmetic plus minus
skills | Skills | puzzle abilities strengths fit
exam | Exam | test quiz score grade
childcare | Childcare | blocks toys nursery daycare play
`
    ],
    [
        'Home and buildings',
        `
home | Home | residence household living address
city | City | skyline downtown urban municipality
store | Store | shop retail branch outlet
bank | Bank | institution government museum finance
factory | Factory | plant manufacturing industry production
warehouse | Warehouse | storage inventory depot stock
worship | Place of worship | church mosque temple synagogue faith religion prayer
apartment | Apartment | flat unit rental tenant
bed | Bedroom | bed sleep accommodation stay
sofa | Living room | sofa couch furniture
bath | Bathroom | bath tub shower
lamp | Lighting | lamp light decor
plant | Garden | plant pot houseplant yard landscaping
floor_plan | Floor plan | layout rooms blueprint architecture
mortgage | Mortgage | home loan house price finance
for_sale | For sale | sign listing property real estate agent
laundry | Laundry | washing machine appliance clothes
fridge | Appliances | fridge refrigerator kitchen
electricity | Electricity | plug power socket utilities
plumbing | Plumbing | tap faucet water leak
fire | Heating | fire flame gas boiler
trash | Waste | trash bin garbage disposal
`
    ],
    [
        'Travel',
        `
plane | Travel | flight trip journey
car | Vehicle | car transport parking driving
bus | Bus | public transport shuttle coach
train | Train | rail metro subway commute
bicycle | Bicycle | bike cycling ride
cruise | Cruise | ship boat ferry voyage
rocket | Launch | rocket startup release space
luggage | Luggage | suitcase baggage bag packing
passport | Passport | visa border nationality citizenship
hotel | Hotel | bell reception lodging concierge
parking | Parking | car park space permit
fuel | Fuel | gas petrol pump mileage
steering_wheel | Driver | steering wheel licence chauffeur
walking | Walking | pedestrian on foot steps
tent | Camping | tent campsite outdoors
vacation | Vacation | palm beach holiday leave time off
`
    ],
    [
        'Trades and tools',
        `
repairs | Repairs | wrench spanner maintenance fix service
hammer | Hammer | build carpentry renovation
drill | Drill | power tool equipment
paint_roller | Decorating | paint roller renovation walls
masonry | Masonry | bricks wall building material
shovel | Groundwork | shovel dig excavation landscaping
construction | Construction | crane building project site
toolbox | Toolbox | kit equipment technician
machinery | Machinery | gear cog mechanical engineering
parts | Parts | nut bolt component hardware
cleaning | Cleaning | broom sweep housekeeping janitor
solar | Solar | panel renewable energy sun
farming | Farming | tractor agriculture crop field
`
    ],
    [
        'Technology',
        `
laptop | Device | computer online equipment technology it
computer | Computer | desktop monitor screen pc
tablet | Tablet | ipad device touch
printer | Printer | print paper fax copy
internet | Internet | wifi wireless connection network
cloud | Cloud | online storage hosting saas
chip | Hardware | chip processor electronics
bug | Bug report | issue defect error problem insect
automation | Automation | robot bot ai assistant
qr_code | QR code | scan square link
`
    ],
    [
        'Food and drink',
        `
meals | Meals | cutlery fork knife restaurant dining lunch
coffee | Coffee | tea cup hot drink break cafe
healthy_eating | Healthy eating | apple diet dietary nutrition
pizza | Pizza | slice fast food order
burger | Fast food | burger sandwich lunch
dessert | Dessert | ice cream sweet treat
wine | Drinks | wine glass bar alcohol beverage
water | Water | bottle hydration drink
bakery | Bakery | bread loaf toast
vegetables | Vegetables | carrot vegetarian vegan produce
seafood | Seafood | fish fishing aquarium
grains | Grains | wheat gluten cereal allergy
catering | Catering | chef hat kitchen cook
takeout | Takeout | cup to go soda takeaway
`
    ],
    [
        'Nature and animals',
        `
leaf | Environment | nature green sustainability
pets | Pets | paw animal veterinary adoption
dog | Dog | puppy canine breed
cat | Cat | kitten feline
bird | Bird | wildlife poultry
butterfly | Butterfly | insect spring transformation
tree | Tree | park forestry nature
forest | Forest | pine evergreen woodland christmas
flower | Flower | bloom florist bouquet
sun | Weather | sun sunny summer day
moon | Night | moon evening sleep dark
rain | Rain | cloud storm flood
winter | Winter | snowflake cold ice air conditioning
energy | Energy | lightning bolt power fast electric
umbrella | Insurance | umbrella cover policy claim protection
mountain | Mountain | hiking outdoors adventure peak
sea | Sea | waves ocean river swimming pool
recycling | Recycling | reuse refresh renew repeat
`
    ],
    [
        'Sports and arts',
        `
camera | Photos | picture image camera media
soccer | Soccer | football ball team match
basketball | Basketball | ball court league
fitness | Fitness | gym dumbbell workout exercise training
running | Running | jog marathon active
wellness | Wellness | yoga meditation relax spa
swimming | Swimming | pool water lessons
games | Games | controller video play console
music | Music | note song concert band
art | Art | palette design creative color colour
theater | Theater | mask drama performance play
movies | Movies | film cinema video
gallery | Gallery | picture frame image artwork
crafts | Crafts | scissors cut hobby hairdresser salon
clothing | Clothing | shirt size uniform apparel
strategy | Strategy | chess plan tactics
coach | Coaching | whistle referee trainer
`
    ],
    [
        'Feedback and general',
        `
star | Rating | feedback review favourite score
thumbs_up | Satisfaction | like approve feedback happy
lightbulb | Ideas | suggestions innovation tips
question | Questions | help faq ask support
info | Information | about details notes
headset | Support | help service customer contact center
bell | Notifications | alerts reminders updates subscribe
flag | Goals | milestone objective priority
settings | Preferences | settings options choices
thumbs_down | Dislike | thumbs down disapprove unhappy
happy | Happy | smile good mood satisfied
neutral | Neutral | okay average mood face
unhappy | Unhappy | sad complaint bad mood
testimonial | Testimonial | quote story review words
poll | Poll | survey chart answers results
vote | Vote | ballot election choose nominate
search | Search | find look up magnifier
complete | Complete | check done finished yes confirm
declined | Declined | cross no reject error
add | Add | plus more extra new
upload | Upload | send file import add
saved | Saved | bookmark favourite later
sparkle | What's new | sparkle special magic highlight
options | Options | layers levels plans tiers
categories | Categories | grid sections types apps
awareness | Awareness | ribbon cause campaign cancer
remembrance | Remembrance | candle memorial funeral tribute
accessibility | Accessibility | accommodation inclusive support needs disability disabled
journey | Journey | route path steps process stages
`
    ]
];

/** [{ label, icons: [{ key, label, words }] }], in picker order. */
export const ICON_TOPICS = TOPICS.map(([label, rows]) => ({
    label,
    icons: rows
        .trim()
        .split('\n')
        .map((row) => {
            const [key, name, words] = row.split('|').map((s) => s.trim());
            return { key, label: name, words };
        })
}));

const LABELS = new Map(
    ICON_TOPICS.flatMap((topic) => topic.icons).map((i) => [i.key, i.label])
);

/** The friendly name of a saved icon, or '' when the set doesn't know it. */
export function iconLabel(key) {
    return LABELS.get(key) || '';
}

/** Every word an icon answers to, from its label, words and key. */
const WORDS = new Map(
    ICON_TOPICS.flatMap((topic) => topic.icons).map((i) => [
        i.key,
        `${i.label} ${i.words} ${i.key.replace(/_/g, ' ')}`
            .toLowerCase()
            .split(' ')
    ])
);

/** A typed word and its singular: "allergies" also tries "allergy". */
function forms(term) {
    if (term.length > 4 && term.endsWith('ies')) {
        return [term, `${term.slice(0, -3)}y`];
    }
    return term.length > 3 && term.endsWith('s')
        ? [term, term.slice(0, -1)]
        : [term];
}

/** 2 = the icon has this word, 1 = one of its words starts with it, 0 = no. */
function match(icon, tries) {
    const words = WORDS.get(icon.key);
    if (tries.some((t) => words.includes(t))) return 2;
    return tries.some((t) => words.some((w) => w.startsWith(t))) ? 1 : 0;
}

/**
 * The topics holding icons that match the search, empty ones left out. People
 * type their section's title ("Emergency contact"), so icons matching every
 * word win, and when none does, any word will do. Whole words come first:
 * "car" shows Vehicle before Care.
 */
export function findIcons(search) {
    const terms = String(search || '')
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .map(forms);
    if (!terms.length) return ICON_TOPICS;
    const scored = ICON_TOPICS.map((topic) => ({
        label: topic.label,
        rows: topic.icons.map((icon) => {
            const hits = terms.map((tries) => match(icon, tries));
            return { icon, all: hits.every(Boolean), best: Math.max(...hits) };
        })
    }));
    const strict = scored.some((topic) => topic.rows.some((r) => r.all));
    return scored
        .map((topic) => {
            const rows = topic.rows
                .filter((r) => (strict ? r.all : r.best > 0))
                .sort((a, b) => b.best - a.best);
            return {
                label: topic.label,
                icons: rows.map((r) => r.icon),
                best: rows.length ? rows[0].best : 0
            };
        })
        .filter((topic) => topic.icons.length)
        .sort((a, b) => b.best - a.best)
        .map(({ label, icons }) => ({ label, icons }));
}
