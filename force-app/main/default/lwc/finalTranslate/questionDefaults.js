/**
 * Built-in words are stored in defaults.js. This inventory only decides
 * which questions use each word and where to offer it in Translate.
 */
const AGREEMENT = [
    'StronglyDisagree',
    'Disagree',
    'Neutral',
    'Agree',
    'StronglyAgree'
];
export const SENTIMENTS = [
    'VeryUnhappy',
    'Unhappy',
    'Neutral',
    'Happy',
    'VeryHappy'
];

// The four-point legacy matrix starts with Disagree at 1. Never add an
// extra column to an existing grid or renumber its saved answers.
export function defaultPoints(type, translate) {
    const names = type === 'matrix' ? AGREEMENT.slice(1) : AGREEMENT;
    return names.map((name, i) => ({
        value: i + 1,
        label: translate('Final_Run_' + name)
    }));
}

const ADDRESS = {
    AddressStreet: 'Street label',
    AddressCity: 'City label',
    AddressProvince: 'State or province label',
    AddressPostalCode: 'Postal code label',
    AddressCountry: 'Country label'
};
const ADDRESS_SEARCH = {
    AddressNoMatches: 'No addresses',
    AddressSearchDown: 'Search unavailable',
    AddressSearchHint: 'Search hint',
    AddressFilled: 'Selection confirmation',
    AddressGroupMore: 'More addresses',
    AddressSearching: 'Searching'
};
const RESULTS = { ResultOne: 'One result', ResultsMany: 'Result count' };
// Action labels stay in the main list even when they also name an icon
// button for screen readers. Keep the role independent of the wording.
const button = (kind) => ({ kind, button: true });
const LOOKUP = {
    LookupSignIn: 'Sign-in prompt',
    ClearNamed: button('Clear named field button'),
    ClearSelection: button('Clear selection button'),
    ResultsNamed: 'Named results',
    SearchResults: 'Results list',
    ThisSelection: 'Selection name',
    SelectionStale: 'Selection changed',
    Searching: 'Searching',
    TypeMore: 'Minimum search length',
    NoMatches: 'No matches'
};
const FILE = {
    AddFile: button('Add file button'),
    RemoveFile: button('Remove file button'),
    FileUpTo: 'Size limit',
    FileReadFailed: 'File read error',
    FileTooLarge: 'File size error',
    Retry: button('Retry button'),
    UploadPreparing: 'Preparing upload',
    UploadReady: 'Attached status',
    UploadChecking: 'Checking status',
    UploadUnavailable: 'Upload unavailable',
    UploadStatusFailed: 'Upload check failed',
    UploadSize: 'Size error'
};
const RANKING = {
    MoveUp: button('Move up button'),
    MoveDown: button('Move down button'),
    RankMoved: 'Move announcement'
};
const OTHER = {
    Other: 'Other option',
    OwnAnswerPlaceholder: 'Other placeholder'
};

export function inputOf(el) {
    return el.type === 'field'
        ? el.config?.inputType || el.render?.inputType
        : undefined;
}

// The fixture generator reads these same groups and their English defaults for
// Apex. A null family means a separate text for each matching question.
const WORD_GROUPS = {
    required: ['Questions', { Required: 'Required marker' }],
    invalid: ['Questions', { ValueNotValid: 'Validation error' }],
    missingRows: ['Questions', { PleaseAnswer: 'Missing statements' }],
    email: ['Questions', { EmailFormat: 'Email format' }],
    address: [null, ADDRESS],
    addressRequired: ['Address', { AddressPartRequired: 'Required part' }],
    searchLabel: [null, { AddressSearch: 'Search label' }],
    addressSearch: ['Address search', ADDRESS_SEARCH],
    results: ['Search results', RESULTS],
    lookup: ['Record search', LOOKUP],
    other: [null, OTHER],
    otherAnswer: ['Other answers', { OtherAria: 'Answer field name' }],
    unnamed: ['Other answers', { ThisQuestion: 'Question name' }],
    file: ['File uploads', FILE],
    multiple: ['File uploads', { AddFiles: button('Add files button') }],
    fileTypes: ['File uploads', { FileHintAccept: 'Allowed types and size' }],
    anyFile: ['File uploads', { FileHintAny: 'Any file type' }],
    ranking: ['Ranking', RANKING],
    emoji: [
        null,
        Object.fromEntries(
            SENTIMENTS.map((name, i) => [
                name,
                'Emoji ' + (i + 1) + ' · accessible name'
            ])
        )
    ],
    emojiScore: ['Scales', { EmojiOf: 'Emoji score' }],
    rating: ['Scales', { PageOf: 'Rating score' }],
    slider: ['Scales', { SliderRange: 'Slider range' }],
    end: ['Scales', { ScaleEnd: 'Scale endpoint' }],
    range: ['Scales', { ScaleRange: 'Scale range' }],
    table: [
        'Repeating rows',
        {
            Row: 'Row heading',
            Actions: 'Actions heading',
            RowN: 'Row number'
        }
    ],
    related: [
        'Repeating rows',
        {
            ViewAll: button('View all button'),
            OpensNewTab: 'New tab notice'
        }
    ],
    readOnly: [
        'Repeating rows',
        {
            TryAgain: button('Retry button'),
            NoValue: 'Empty value'
        }
    ],
    editable: [
        'Repeating rows',
        {
            NewEntry: 'New entry name',
            ViewOnly: 'Read only',
            ViewOnlySr: 'Read only notice',
            Open: button('Open button')
        }
    ],
    relatedTable: [
        'Repeating rows',
        {
            NameN: 'Record number',
            New: 'New entry marker'
        }
    ]
};

function wordsFor(own, shared) {
    return (group) => {
        const [family, labels] = WORD_GROUPS[group];
        if (family) shared(family, labels);
        else own(labels);
    };
}

export function questionWords(el, renderAs, own, shared) {
    const add = wordsFor(own, shared);
    const cfg = el.config || {};
    const input = inputOf(el);
    const rules = Array.isArray(el.validation) ? el.validation : [];
    const required = el.required || rules.some((r) => r?.type === 'required');
    if (required) add('required');
    if (rules.some((r) => r && !r.message)) {
        add('invalid');
        if (
            el.type === 'matrix' &&
            rules.some((r) => r?.type === 'required' && !r.message)
        ) {
            add('missingRows');
        }
    }
    if (input === 'email' && !el.binding?.field) add('email');
    if (input === 'address') {
        add('address');
        if (required) add('addressRequired');
        if (cfg.addressSearch) {
            add('searchLabel');
            add('addressSearch');
            add('results');
        }
    }
    if (input === 'lookup' || input === 'reference') {
        add('lookup');
        add('results');
    }
    if (el.type === 'field' && cfg.allowOther) {
        add('other');
        add('otherAnswer');
        if (!el.label) add('unnamed');
    }
    if (el.type === 'file') {
        add('file');
        if (cfg.multiple) add('multiple');
        add(cfg.accept ? 'fileTypes' : 'anyFile');
    }
    if (el.type === 'ranking') add('ranking');
    if (el.type === 'emojiScale') {
        add('emoji');
        add('emojiScore');
    }
    if (el.type === 'rating') add('rating');
    const slider = el.type === 'field' && renderAs === 'Slider';
    if (slider) add('slider');
    if (
        (slider || ['nps', 'rating', 'scale'].includes(el.type)) &&
        (cfg.leftLabel || cfg.rightLabel)
    ) {
        add('end');
        if (!slider) add('range');
    }
}

// When Studio saved the standard scale explicitly, its words should
// still follow the org language. A custom point always keeps its wording.
export function pointDefault(length, index) {
    if (length !== 4 && length !== 5) return undefined;
    return 'Final_Run_' + AGREEMENT[index + 5 - length];
}

export function repeatWords(section, shared) {
    const repeat = section.repeat;
    if (!repeat) return;
    const add = wordsFor(null, shared);
    if (repeat.style === 'table') {
        add('table');
        if (section.elements?.some?.((el) => el?.required)) add('required');
    }
    if (repeat.childObject) {
        add('related');
        add(repeat.readOnly ? 'readOnly' : 'editable');
        if (!repeat.readOnly && repeat.style === 'table') add('relatedTable');
    }
}
