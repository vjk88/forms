/**
 * The Freeform starter shelf: each starter's name, questions and suggested
 * Salesforce steps (FREEFORM_SPEC 6.1). Pure data, no queries and no DML.
 *
 * Keys and element ids are permanent: answer rows store the id. Suggested
 * steps are fitted to the org by FinalStarterMapping before they are saved,
 * so a starter may name a field this org doesn't have.
 */
public with sharing class FinalFreeformStarters {
    private static final String SHORT_TEXT = 'text';
    private static final String LONG_TEXT = 'textarea';
    private static final String EMAIL = 'email';
    private static final String PHONE = 'phone';
    private static final String LINK = 'url';
    private static final String DAY = 'date';
    private static final String DROPDOWN = 'Dropdown';
    private static final String RADIOS = 'Radio_Buttons';
    private static final String CHECKBOXES = 'Checkbox_Group';
    private static final List<String> URGENCY = new List<String>{
        'Low',
        'Medium',
        'High'
    };

    /** One starter: its suggested form name, pages and Salesforce steps. */
    public class Starter {
        public String name;
        public List<Object> pages = new List<Object>();
        public List<Object> steps = new List<Object>();

        private Starter(String name) {
            this.name = name;
        }

        private Starter page(String id, String title, List<Object> questions) {
            pages.add(
                new Map<String, Object>{
                    'id' => 'pg_' + id,
                    'name' => title,
                    'sections' => new List<Object>{
                        new Map<String, Object>{
                            'id' => 'sec_' + id,
                            'title' => title,
                            'style' => 'card',
                            'columns' => 2,
                            'elements' => questions
                        }
                    }
                }
            );
            return this;
        }

        private Starter step(Map<String, Object> step) {
            steps.add(step);
            return this;
        }
    }

    /**
     * @param key a starter key from the creation shelf
     * @return a fresh starter, or null when the key is unknown
     */
    public static Starter forKey(String key) {
        switch on key {
            when 'blank' {
                return blank();
            }
            when 'contact' {
                return contactRequest();
            }
            when 'eventRegistration' {
                return eventRegistration();
            }
            when 'support' {
                return supportRequest();
            }
            when 'demo' {
                return demoRequest();
            }
            when 'partner' {
                return partnerApplication();
            }
            when 'employee' {
                return employeeRequest();
            }
            when 'incident' {
                return incidentReport();
            }
            when 'volunteer' {
                return volunteerApplication();
            }
            when 'job' {
                return jobApplication();
            }
            when else {
                return null;
            }
        }
    }

    // ----- starters ---------------------------------------------------------

    private static Starter blank() {
        Starter s = new Starter('Untitled Freeform')
            .page('1', 'Questions', new List<Object>());
        // An empty canvas keeps the plain one-column section it always had.
        Map<String, Object> page = (Map<String, Object>) s.pages[0];
        ((Map<String, Object>) ((List<Object>) page.get('sections'))[0])
            .put('columns', 1);
        return s;
    }

    private static Starter contactRequest() {
        return new Starter('Contact Request')
            .page(
                'contact',
                'Your details',
                new List<Object>{
                    must(ask('contact_name', 'Your name', SHORT_TEXT)),
                    must(half(ask('contact_email', 'Email address', EMAIL))),
                    half(ask('contact_phone', 'Phone number', PHONE)),
                    must(ask('contact_message', 'How can we help?', LONG_TEXT))
                }
            );
    }

    private static Starter eventRegistration() {
        return new Starter('Event Registration')
            .page(
                'registration',
                'Attendee',
                new List<Object>{
                    must(ask('registration_name', 'Full name', SHORT_TEXT)),
                    must(ask('registration_email', 'Email address', EMAIL)),
                    ask(
                        'registration_company',
                        'Company or organization',
                        SHORT_TEXT
                    )
                }
            )
            .page(
                'event_details',
                'Event details',
                new List<Object>{
                    // A list, not a calendar: a calendar lets people pick a
                    // day the event isn't on.
                    must(
                        choose(
                            'registration_date',
                            'Which date will you attend?',
                            RADIOS,
                            new List<String>{ 'First date', 'Second date' }
                        )
                    ),
                    ask(
                        'registration_accessibility',
                        'Accessibility or dietary requests',
                        LONG_TEXT
                    )
                }
            );
    }

    private static Starter supportRequest() {
        return new Starter('Support Request')
            .page(
                'support_you',
                'Your details',
                new List<Object>{
                    must(
                        half(
                            atMost(
                                40,
                                ask('support_first', 'First name', SHORT_TEXT)
                            )
                        )
                    ),
                    must(
                        half(
                            atMost(
                                80,
                                ask('support_last', 'Last name', SHORT_TEXT)
                            )
                        )
                    ),
                    must(half(ask('support_email', 'Email address', EMAIL))),
                    half(ask('support_phone', 'Phone number', PHONE))
                }
            )
            .page(
                'support',
                'Your request',
                new List<Object>{
                    must(
                        choose(
                            'support_type',
                            'What kind of request is this?',
                            RADIOS,
                            new List<String>{
                                'Question',
                                'Problem',
                                'Feature Request'
                            }
                        )
                    ),
                    must(
                        atMost(
                            255,
                            ask(
                                'support_subject',
                                'What do you need help with?',
                                SHORT_TEXT
                            )
                        )
                    ),
                    must(ask('support_description', 'Tell us more', LONG_TEXT)),
                    must(
                        choose(
                            'support_urgency',
                            'How urgent is it?',
                            RADIOS,
                            URGENCY
                        )
                    ),
                    showWhen(
                        ask(
                            'support_url',
                            'Page or link where it happens',
                            LINK
                        ),
                        'support_type',
                        'Problem'
                    ),
                    showWhen(
                        upload('support_files', 'Screenshots', null),
                        'support_type',
                        'Problem'
                    )
                }
            )
            .step(
                findOrCreate(
                    'support_contact',
                    'Contact',
                    'Email',
                    'support_email',
                    new List<Object>{
                        fromAnswer('FirstName', 'support_first'),
                        fromAnswer('LastName', 'support_last'),
                        fromAnswer('Email', 'support_email'),
                        fromAnswer('Phone', 'support_phone')
                    }
                )
            )
            .step(
                create(
                    'support_case',
                    'Case',
                    new List<Object>{
                        fromStep('ContactId', 'support_contact'),
                        fromAnswer('Subject', 'support_subject'),
                        fromAnswer('Description', 'support_description'),
                        fromAnswer('Type', 'support_type'),
                        fromAnswer('Priority', 'support_urgency'),
                        fixed('Origin', 'Web')
                    }
                )
            );
    }

    private static Starter demoRequest() {
        return new Starter('Demo Request')
            .page(
                'demo',
                'About you',
                new List<Object>{
                    must(
                        half(
                            atMost(
                                40,
                                ask('demo_first', 'First name', SHORT_TEXT)
                            )
                        )
                    ),
                    must(
                        half(
                            atMost(
                                80,
                                ask('demo_last', 'Last name', SHORT_TEXT)
                            )
                        )
                    ),
                    must(half(ask('demo_email', 'Work email', EMAIL))),
                    half(ask('demo_phone', 'Phone number', PHONE)),
                    must(
                        half(
                            atMost(
                                255,
                                ask('demo_company', 'Company', SHORT_TEXT)
                            )
                        )
                    ),
                    half(
                        atMost(128, ask('demo_title', 'Job title', SHORT_TEXT))
                    )
                }
            )
            .page(
                'demo_needs',
                'What you’re looking for',
                new List<Object>{
                    half(
                        choose(
                            'demo_size',
                            'How big is your team?',
                            DROPDOWN,
                            new List<String>{
                                '1–10',
                                '11–50',
                                '51–200',
                                '201–1,000',
                                'More than 1,000'
                            }
                        )
                    ),
                    half(
                        choose(
                            'demo_when',
                            'When would you like to start?',
                            DROPDOWN,
                            new List<String>{
                                'Right away',
                                'In 1–3 months',
                                'In 3–6 months',
                                'Just looking'
                            }
                        )
                    ),
                    must(
                        ask(
                            'demo_goal',
                            'What would you like to see?',
                            LONG_TEXT
                        )
                    ),
                    must(
                        consent(
                            'demo_consent',
                            'You may contact me about this request',
                            'We’ll use your details to arrange the demo.'
                        )
                    )
                }
            )
            .step(
                create(
                    'demo_lead',
                    'Lead',
                    new List<Object>{
                        fromAnswer('FirstName', 'demo_first'),
                        fromAnswer('LastName', 'demo_last'),
                        fromAnswer('Company', 'demo_company'),
                        fromAnswer('Title', 'demo_title'),
                        fromAnswer('Email', 'demo_email'),
                        fromAnswer('Phone', 'demo_phone'),
                        fromAnswer('Description', 'demo_goal'),
                        fixed('LeadSource', 'Web')
                    }
                )
            );
    }

    private static Starter partnerApplication() {
        return new Starter('Partner Application')
            .page(
                'partner_company',
                'Organization',
                new List<Object>{
                    must(
                        half(
                            atMost(
                                255,
                                ask(
                                    'partner_company',
                                    'Organization name',
                                    SHORT_TEXT
                                )
                            )
                        )
                    ),
                    half(atMost(255, ask('partner_website', 'Website', LINK))),
                    must(
                        half(
                            atMost(
                                40,
                                ask(
                                    'partner_first',
                                    'Contact’s first name',
                                    SHORT_TEXT
                                )
                            )
                        )
                    ),
                    must(
                        half(
                            atMost(
                                80,
                                ask(
                                    'partner_last',
                                    'Contact’s last name',
                                    SHORT_TEXT
                                )
                            )
                        )
                    ),
                    must(half(ask('partner_email', 'Work email', EMAIL))),
                    half(ask('partner_phone', 'Phone number', PHONE))
                }
            )
            .page(
                'partner_fit',
                'Partnership',
                new List<Object>{
                    must(
                        choose(
                            'partner_kind',
                            'How would you like to work together?',
                            CHECKBOXES,
                            new List<String>{
                                'Refer customers',
                                'Resell',
                                'Deliver services',
                                'Build an integration'
                            }
                        )
                    ),
                    must(
                        ask(
                            'partner_focus',
                            'What would you like to partner on?',
                            LONG_TEXT
                        )
                    ),
                    ask('partner_experience', 'Relevant experience', LONG_TEXT)
                }
            )
            .step(
                create(
                    'partner_account',
                    'Account',
                    new List<Object>{
                        fromAnswer('Name', 'partner_company'),
                        fromAnswer('Website', 'partner_website'),
                        fromAnswer('Description', 'partner_focus')
                    }
                )
            )
            .step(
                create(
                    'partner_person',
                    'Contact',
                    new List<Object>{
                        fromStep('AccountId', 'partner_account'),
                        fromAnswer('FirstName', 'partner_first'),
                        fromAnswer('LastName', 'partner_last'),
                        fromAnswer('Email', 'partner_email'),
                        fromAnswer('Phone', 'partner_phone')
                    }
                )
            );
    }

    private static Starter employeeRequest() {
        return new Starter('Employee Request')
            .page(
                'employee',
                'About you',
                new List<Object>{
                    must(
                        half(
                            atMost(
                                80,
                                ask('employee_name', 'Your name', SHORT_TEXT)
                            )
                        )
                    ),
                    must(half(ask('employee_email', 'Work email', EMAIL))),
                    ask('employee_team', 'Team or department', SHORT_TEXT)
                }
            )
            .page(
                'employee_request',
                'Your request',
                new List<Object>{
                    must(
                        named(
                            'Who_should_help_you',
                            choose(
                                'employee_kind',
                                'Who should help you?',
                                RADIOS,
                                new List<String>{ 'IT', 'HR', 'Facilities' }
                            )
                        )
                    ),
                    showWhen(
                        choose(
                            'employee_it',
                            'What do you need from IT?',
                            DROPDOWN,
                            new List<String>{
                                'New equipment',
                                'Something is broken',
                                'Software',
                                'Access to a system',
                                'Something else'
                            }
                        ),
                        'employee_kind',
                        'IT'
                    ),
                    showWhen(
                        choose(
                            'employee_hr',
                            'What is it about?',
                            DROPDOWN,
                            new List<String>{
                                'Time off',
                                'Pay',
                                'Benefits',
                                'A letter or document',
                                'Something else'
                            }
                        ),
                        'employee_kind',
                        'HR'
                    ),
                    showWhen(
                        ask(
                            'employee_place',
                            'Which building or room?',
                            SHORT_TEXT
                        ),
                        'employee_kind',
                        'Facilities'
                    ),
                    must(
                        named(
                            'Your_request_in_a_few_words',
                            atMost(
                                200,
                                ask(
                                    'employee_subject',
                                    'Your request in a few words',
                                    SHORT_TEXT
                                )
                            )
                        )
                    ),
                    ask(
                        'employee_details',
                        'Anything we should know?',
                        LONG_TEXT
                    ),
                    must(
                        half(
                            choose(
                                'employee_urgency',
                                'How urgent is it?',
                                DROPDOWN,
                                URGENCY
                            )
                        )
                    ),
                    half(ask('employee_by', 'When do you need it by?', DAY)),
                    // the Case says which team, wherever it is listed
                    workedOut(
                        'employee_case_subject',
                        'Case subject',
                        'TEXT({!el_employee_kind}) & ": " & {!el_employee_subject}'
                    )
                }
            )
            .step(
                create(
                    'employee_case',
                    'Case',
                    new List<Object>{
                        fromAnswer('Subject', 'employee_case_subject'),
                        fromAnswer('Description', 'employee_details'),
                        fromAnswer('Priority', 'employee_urgency'),
                        fromAnswer('SuppliedName', 'employee_name'),
                        fromAnswer('SuppliedEmail', 'employee_email'),
                        fixed('Origin', 'Web')
                    }
                )
            );
    }

    private static Starter incidentReport() {
        return new Starter('Incident Report')
            .page(
                'incident',
                'What happened',
                new List<Object>{
                    must(
                        named(
                            'What_happened_in_a_few_words',
                            atMost(
                                120,
                                ask(
                                    'incident_subject',
                                    'What happened, in a few words?',
                                    SHORT_TEXT
                                )
                            )
                        )
                    ),
                    must(
                        half(
                            named(
                                'Date_Answer',
                                ask('incident_date', 'Date', DAY)
                            )
                        )
                    ),
                    half(ask('incident_time', 'About what time?', SHORT_TEXT)),
                    must(
                        named(
                            'Where_did_it_happen',
                            atMost(
                                100,
                                ask(
                                    'incident_place',
                                    'Where did it happen?',
                                    SHORT_TEXT
                                )
                            )
                        )
                    ),
                    must(
                        ask(
                            'incident_details',
                            'Describe what happened',
                            LONG_TEXT
                        )
                    ),
                    upload('incident_photos', 'Photos', null)
                }
            )
            .page(
                'incident_people',
                'People involved',
                new List<Object>{
                    must(
                        named(
                            'Was_anyone_hurt',
                            yesNo('incident_hurt', 'Was anyone hurt?')
                        )
                    ),
                    showWhen(
                        ask(
                            'incident_who',
                            'Who was hurt, and how?',
                            LONG_TEXT
                        ),
                        'incident_hurt',
                        'true'
                    ),
                    showWhen(
                        choose(
                            'incident_care',
                            'What care did they get?',
                            RADIOS,
                            new List<String>{
                                'None needed',
                                'First aid',
                                'Doctor or hospital'
                            }
                        ),
                        'incident_hurt',
                        'true'
                    ),
                    yesNo('incident_seen', 'Did anyone see it happen?'),
                    showWhen(
                        ask(
                            'incident_witnesses',
                            'Witness names and how to reach them',
                            LONG_TEXT
                        ),
                        'incident_seen',
                        'true'
                    ),
                    must(
                        half(
                            atMost(
                                80,
                                ask('incident_name', 'Your name', SHORT_TEXT)
                            )
                        )
                    ),
                    must(half(ask('incident_email', 'Your email', EMAIL))),
                    // the Case says where, when and whether anyone was hurt
                    workedOut(
                        'incident_case_subject',
                        'Case subject',
                        'IF({!el_incident_hurt}, "Injury at ", "Incident at ")' +
                            ' & {!el_incident_place} & ", "' +
                            ' & TEXT({!el_incident_date}) & ": "' +
                            ' & {!el_incident_subject}'
                    )
                }
            )
            .step(
                create(
                    'incident_case',
                    'Case',
                    new List<Object>{
                        fromAnswer('Subject', 'incident_case_subject'),
                        fromAnswer('Description', 'incident_details'),
                        fromAnswer('SuppliedName', 'incident_name'),
                        fromAnswer('SuppliedEmail', 'incident_email'),
                        fixed('Origin', 'Web')
                    }
                )
            );
    }

    private static Starter volunteerApplication() {
        return new Starter('Volunteer Application')
            .page(
                'volunteer',
                'About you',
                new List<Object>{
                    must(
                        half(
                            atMost(
                                40,
                                ask('volunteer_first', 'First name', SHORT_TEXT)
                            )
                        )
                    ),
                    must(
                        half(
                            atMost(
                                80,
                                ask('volunteer_last', 'Last name', SHORT_TEXT)
                            )
                        )
                    ),
                    must(half(ask('volunteer_email', 'Email address', EMAIL))),
                    half(ask('volunteer_phone', 'Phone number', PHONE))
                }
            )
            .page(
                'volunteer_help',
                'How you’d like to help',
                new List<Object>{
                    must(
                        choose(
                            'volunteer_interest',
                            'What would you like to do?',
                            CHECKBOXES,
                            new List<String>{
                                'Events',
                                'Working with people',
                                'Office help',
                                'Fundraising',
                                'Driving'
                            }
                        )
                    ),
                    choose(
                        'volunteer_days',
                        'When are you free?',
                        CHECKBOXES,
                        new List<String>{
                            'Weekday mornings',
                            'Weekday afternoons',
                            'Weekday evenings',
                            'Weekends'
                        }
                    ),
                    ask(
                        'volunteer_skills',
                        'Skills or experience you’d like to share',
                        LONG_TEXT
                    ),
                    half(
                        ask(
                            'volunteer_emergency',
                            'Emergency contact’s name',
                            SHORT_TEXT
                        )
                    ),
                    half(
                        ask(
                            'volunteer_emergency_phone',
                            'Emergency contact’s phone',
                            PHONE
                        )
                    ),
                    must(
                        consent(
                            'volunteer_consent',
                            'You may contact me about volunteering',
                            'We’ll use your details to match you with ways to help.'
                        )
                    )
                }
            )
            .step(
                findOrCreate(
                    'volunteer_person',
                    'Contact',
                    'Email',
                    'volunteer_email',
                    new List<Object>{
                        fromAnswer('FirstName', 'volunteer_first'),
                        fromAnswer('LastName', 'volunteer_last'),
                        fromAnswer('Email', 'volunteer_email'),
                        fromAnswer('Phone', 'volunteer_phone')
                    }
                )
            );
    }

    /** Salesforce has no standard applicant record, so there is no step. */
    private static Starter jobApplication() {
        return new Starter('Job Application')
            .page(
                'job',
                'About you',
                new List<Object>{
                    must(half(ask('job_first', 'First name', SHORT_TEXT))),
                    must(half(ask('job_last', 'Last name', SHORT_TEXT))),
                    must(half(ask('job_email', 'Email address', EMAIL))),
                    half(ask('job_phone', 'Phone number', PHONE)),
                    ask('job_link', 'LinkedIn or portfolio', LINK)
                }
            )
            .page(
                'job_role',
                'The role',
                new List<Object>{
                    must(
                        half(
                            ask(
                                'job_title',
                                'Which role are you applying for?',
                                SHORT_TEXT
                            )
                        )
                    ),
                    half(ask('job_start', 'When could you start?', DAY)),
                    must(upload('job_resume', 'Résumé', '.pdf,.doc,.docx')),
                    ask('job_why', 'Why this role?', LONG_TEXT),
                    must(
                        consent(
                            'job_consent',
                            'You may keep my details to review this application',
                            'We’ll only use them for hiring.'
                        )
                    )
                }
            );
    }

    // ----- questions --------------------------------------------------------

    private static Map<String, Object> element(
        String id,
        String type,
        String label,
        Map<String, Object> config
    ) {
        return new Map<String, Object>{
            'id' => 'el_' + id,
            'type' => type,
            'binding' => null,
            'label' => label,
            'required' => false,
            'validation' => new List<Object>(),
            'visibility' => null,
            'width' => 2,
            'config' => config
        };
    }

    private static Map<String, Object> ask(
        String id,
        String label,
        String inputType
    ) {
        return element(
            id,
            'field',
            label,
            new Map<String, Object>{ 'inputType' => inputType }
        );
    }

    /** The stored value is the label, so answers read well everywhere. */
    private static Map<String, Object> choose(
        String id,
        String label,
        String renderAs,
        List<String> choices
    ) {
        List<Object> options = new List<Object>();
        for (String choice : choices) {
            options.add(
                new Map<String, Object>{ 'label' => choice, 'value' => choice }
            );
        }
        return element(
            id,
            'field',
            label,
            new Map<String, Object>{
                'inputType' => 'picklist',
                'renderAs' => renderAs,
                'options' => options
            }
        );
    }

    private static Map<String, Object> yesNo(String id, String label) {
        return element(
            id,
            'yesNo',
            label,
            new Map<String, Object>{ 'yesLabel' => 'Yes', 'noLabel' => 'No' }
        );
    }

    private static Map<String, Object> consent(
        String id,
        String label,
        String words
    ) {
        return element(
            id,
            'consent',
            label,
            new Map<String, Object>{ 'html' => '<p>' + words + '</p>' }
        );
    }

    /** @param accept file endings allowed, or null for any file */
    private static Map<String, Object> upload(
        String id,
        String label,
        String accept
    ) {
        Map<String, Object> config = new Map<String, Object>{
            'multiple' => accept == null
        };
        if (accept != null) {
            config.put('accept', accept);
        }
        return element(id, 'file', label, config);
    }

    /**
     * A hidden calculated answer that joins others into one line. The names
     * are what the formula editor shows for the questions it reads.
     */
    private static Map<String, Object> workedOut(
        String id,
        String label,
        String formula
    ) {
        return new Map<String, Object>{
            'id' => 'el_' + id,
            'type' => FinalFormulaSpec.FORMULA_TYPE,
            'binding' => null,
            'label' => label,
            'formulaName' => label.replace(' ', '_'),
            'visibility' => null,
            'width' => 2,
            'config' => new Map<String, Object>{
                'resultType' => 'text',
                'decimals' => 2,
                'blanks' => 'zero',
                'formula' => formula,
                'showOnForm' => false
            }
        };
    }

    /** The name a formula reads this question by. */
    private static Map<String, Object> named(
        String name,
        Map<String, Object> question
    ) {
        question.put('formulaName', name);
        return question;
    }

    private static Map<String, Object> must(Map<String, Object> question) {
        question.put('required', true);
        checks(question)
            .add(
                new Map<String, Object>{
                    'type' => 'required',
                    'message' => 'This field is required.'
                }
            );
        return question;
    }

    /**
     * Stops an answer the Salesforce field can't hold. Without it one long
     * answer fails the step, and no record is made (F2 spec: all or nothing).
     */
    private static Map<String, Object> atMost(
        Integer max,
        Map<String, Object> question
    ) {
        checks(question)
            .add(
                new Map<String, Object>{
                    'type' => 'pattern',
                    'preset' => 'length',
                    'minLen' => 0,
                    'maxLen' => max,
                    'pattern' => '^[\\s\\S]{0,' +
                    max +
                    '}$',
                    'message' => 'Use ' +
                    max +
                    ' characters or fewer.'
                }
            );
        return question;
    }

    private static List<Object> checks(Map<String, Object> question) {
        return (List<Object>) question.get('validation');
    }

    /** Shares its line with the next question when there is room. */
    private static Map<String, Object> half(Map<String, Object> question) {
        question.put('width', 1);
        return question;
    }

    private static Map<String, Object> showWhen(
        Map<String, Object> question,
        String sourceId,
        String value
    ) {
        question.put(
            'visibility',
            new Map<String, Object>{
                'action' => 'show',
                'logic' => 'all',
                'rules' => new List<Object>{
                    new Map<String, Object>{
                        'source' => 'el_' + sourceId,
                        'operator' => 'equals',
                        'value' => value
                    }
                }
            }
        );
        return question;
    }

    // ----- Salesforce steps (FREEFORM_F2_MAPPING_SPEC section 4) ------------

    private static Map<String, Object> create(
        String id,
        String objectApi,
        List<Object> fields
    ) {
        return new Map<String, Object>{
            'id' => 'act_' + id,
            'object' => objectApi,
            'operation' => FinalMappingRules.OP_CREATE,
            'fields' => fields
        };
    }

    /**
     * Searches by one answer. `onMatch` is left out on purpose: whether to
     * update a record that already exists is the author's call (D32), and
     * Publish asks for it.
     */
    private static Map<String, Object> findOrCreate(
        String id,
        String objectApi,
        String searchField,
        String answerId,
        List<Object> fields
    ) {
        Map<String, Object> step = create(id, objectApi, fields);
        step.put('operation', FinalMappingRules.OP_FIND_OR_CREATE);
        step.put(
            'match',
            new Map<String, Object>{
                'filter' => new Map<String, Object>{
                    'logic' => 'all',
                    'rows' => new List<Object>{
                        new Map<String, Object>{
                            'fieldPath' => searchField,
                            'operator' => 'eq',
                            'value' => '$field.el_' + answerId
                        }
                    }
                }
            }
        );
        return step;
    }

    private static Map<String, Object> fromAnswer(String field, String id) {
        return row(
            field,
            new Map<String, Object>{
                'kind' => 'answer',
                'elementKey' => 'el_' + id
            }
        );
    }

    private static Map<String, Object> fromStep(String field, String id) {
        return row(
            field,
            new Map<String, Object>{
                'kind' => 'recordRef',
                'ref' => 'action:act_' + id
            }
        );
    }

    private static Map<String, Object> fixed(String field, String value) {
        return row(
            field,
            new Map<String, Object>{ 'kind' => 'literal', 'value' => value }
        );
    }

    private static Map<String, Object> row(
        String field,
        Map<String, Object> source
    ) {
        return new Map<String, Object>{ 'field' => field, 'source' => source };
    }
}
