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

// Answer wording belongs to a particular question. Controls and assistive
// prompts are shared so authors translate e.g. "Remove {0}" only once.
export function questionWords(el, renderAs, own, shared) {
    const cfg = el.config || {};
    const input = inputOf(el);
    if (el.required || el.validation?.some?.((r) => r?.type === 'required'))
        shared('Questions', { Required: 'Required marker' });
    if (
        Array.isArray(el.validation) &&
        el.validation.some((r) => r && !r.message)
    ) {
        shared('Questions', { ValueNotValid: 'Validation error' });
        if (
            el.type === 'matrix' &&
            el.validation.some((r) => r?.type === 'required' && !r.message)
        ) {
            shared('Questions', { PleaseAnswer: 'Missing statements' });
        }
    }
    if (input === 'email' && !el.binding?.field)
        shared('Questions', { EmailFormat: 'Email format' });
    if (input === 'address') {
        own(ADDRESS);
        if (el.required || el.validation?.some?.((r) => r?.type === 'required'))
            shared('Address', { AddressPartRequired: 'Required part' });
        if (cfg.addressSearch) {
            own({ AddressSearch: 'Search label' });
            shared('Address search', ADDRESS_SEARCH);
            shared('Search results', RESULTS);
        }
    }
    if (input === 'lookup' || input === 'reference') {
        shared('Record search', LOOKUP);
        shared('Search results', RESULTS);
    }
    if (el.type === 'field' && cfg.allowOther) {
        own(OTHER);
        shared('Other answers', { OtherAria: 'Answer field name' });
        if (!el.label)
            shared('Other answers', { ThisQuestion: 'Question name' });
    }
    if (el.type === 'file') {
        shared('File uploads', FILE);
        if (cfg.multiple)
            shared('File uploads', { AddFiles: button('Add files button') });
        shared(
            'File uploads',
            cfg.accept
                ? { FileHintAccept: 'Allowed types and size' }
                : { FileHintAny: 'Any file type' }
        );
    }
    if (el.type === 'ranking') shared('Ranking', RANKING);
    if (el.type === 'emojiScale') {
        SENTIMENTS.forEach((name, i) =>
            own({ [name]: 'Emoji ' + (i + 1) + ' · accessible name' })
        );
        shared('Scales', { EmojiOf: 'Emoji score' });
    }
    if (el.type === 'rating') shared('Scales', { PageOf: 'Rating score' });
    const slider = el.type === 'field' && renderAs === 'Slider';
    if (slider) shared('Scales', { SliderRange: 'Slider range' });
    if (
        (slider || ['nps', 'rating', 'scale'].includes(el.type)) &&
        (cfg.leftLabel || cfg.rightLabel)
    ) {
        shared('Scales', { ScaleEnd: 'Scale endpoint' });
        if (!slider) shared('Scales', { ScaleRange: 'Scale range' });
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
    if (repeat.style === 'table') {
        shared('Repeating rows', {
            Row: 'Row heading',
            Actions: 'Actions heading',
            RowN: 'Row number'
        });
        if (section.elements?.some?.((el) => el?.required))
            shared('Questions', { Required: 'Required marker' });
    }
    if (repeat.childObject) {
        shared('Repeating rows', {
            ViewAll: button('View all button'),
            OpensNewTab: 'New tab notice'
        });
        if (repeat.readOnly) {
            shared('Repeating rows', {
                TryAgain: button('Retry button'),
                NoValue: 'Empty value'
            });
        } else {
            shared('Repeating rows', {
                NewEntry: 'New entry name',
                ViewOnly: 'Read only',
                ViewOnlySr: 'Read only notice',
                Open: button('Open button')
            });
            if (repeat.style === 'table')
                shared('Repeating rows', {
                    NameN: 'Record number',
                    New: 'New entry marker'
                });
        }
    }
}
