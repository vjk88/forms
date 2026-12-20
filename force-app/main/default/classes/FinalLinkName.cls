/** One public name per Form, independent of versions or the selected site. */
public with sharing class FinalLinkName {
    public static final String FORMAT_ERROR = 'Use lowercase letters, numbers and single hyphens, starting with a letter.';
    private static final Pattern VALID = Pattern.compile(
        '^[a-z][a-z0-9]*(-[a-z0-9]+)*$'
    );

    /** Match the field validation rule before doing a lookup. */
    public static Boolean valid(String name) {
        return String.isNotBlank(name) &&
            name.length() <= 80 &&
            VALID.matcher(name).matches();
    }

    /** Leave space for the disambiguating number. */
    public static String slugify(String title) {
        String base = (title == null ? '' : title)
            .toLowerCase()
            .replaceAll('[^a-z0-9]+', '-')
            .replaceAll('^-|-$', '');
        if (String.isBlank(base)) {
            return 'form';
        }
        if (base.substring(0, 1).isNumeric()) {
            base = 'form-' + base;
        }
        return base.left(70).removeEnd('-');
    }

    /** Generated names can include an allocator suffix. */
    public static Boolean isAuto(String name, String title) {
        String base = slugify(title);
        return name == base ||
            (name != null &&
            name.startsWith(base + '-') &&
            name.substring(base.length() + 1).isNumeric());
    }

    /** Reserve explicit names first and allocate any missing names in one query. */
    public static void assign(List<Form__c> forms) {
        Map<String, Integer> next = new Map<String, Integer>();
        Set<String> taken = new Set<String>();
        Map<Integer, String> pending = new Map<Integer, String>();
        for (Integer i = 0; i < forms.size(); i++) {
            Form__c form = forms[i];
            if (String.isNotBlank(form.Link_Name__c)) {
                taken.add(form.Link_Name__c);
                continue;
            }
            String base = slugify(form.Name);
            next.put(base, 1);
            pending.put(i, base);
        }
        if (pending.isEmpty())
            return;
        taken.addAll(new Registry().reserved(next.keySet()));
        for (Integer i : pending.keySet()) {
            String base = pending.get(i);
            Integer suffix = next.get(base);
            String name;
            do {
                name = suffix == 1 ? base : base + '-' + suffix;
                suffix++;
            } while (taken.contains(name));
            next.put(base, suffix);
            taken.add(name);
            forms[i].Link_Name__c = name;
        }
    }

    // The unique index spans all forms. Return only reserved names to the trigger,
    // including names outside the author’s record visibility. No client API.
    private without sharing class Registry {
        @SuppressWarnings('PMD.ApexCRUDViolation')
        public Set<String> reserved(Set<String> bases) {
            List<String> patterns = new List<String>();
            for (String base : bases)
                patterns.add(base + '-%');
            Set<String> names = new Set<String>();
            for (Form__c f : [
                SELECT Link_Name__c
                FROM Form__c
                WHERE Link_Name__c IN :bases OR Link_Name__c LIKE :patterns
            ]) {
                names.add(f.Link_Name__c);
            }
            return names;
        }
    }

    /** Test seam: pretend the org's Error page is (not) set up for short links. */
    @TestVisible
    private static Boolean shortLinksOverride;

    /**
     * Short links (`/forms/name`) only work once an admin has put the guest
     * host on the site's Error page. Until they say so in Form Settings, links
     * use `?f=name`, which every site serves.
     */
    public static Boolean shortLinks() {
        if (shortLinksOverride != null) {
            return shortLinksOverride;
        }
        Final_Settings__c settings = Final_Settings__c.getInstance('org');
        return settings?.Short_Links_Ready__c == true;
    }

    /** Append the identifier to the administrator's existing public page. */
    public static String publicPath(String publicPage, Form__c form) {
        if (String.isBlank(form.Link_Name__c)) {
            return publicPage + '?c__formId=' + form.Id;
        }
        String base = publicPage.replaceAll('/+$', '');
        return shortLinks()
            ? base + '/' + form.Link_Name__c
            : base +
              (base.contains('?') ? '&' : '?') +
              'f=' +
              form.Link_Name__c;
    }

    /** Tokens are URL-safe and remain bound to the form ID. */
    public static String appendToken(String url, String token) {
        return url + (url.contains('?') ? '&' : '?') + 'c__rt=' + token;
    }
}
