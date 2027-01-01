/**
 * @file Standardised handling of the metadata defined by the Open Graph protocol.
 * @author Bart Busschots <opensource@bartificer.ie>
 * @license MIT
 */

/**
 * Constants and helper functions for reading the metadata defined by the Open Graph protocol.
 *
 * The Open Graph protocol stores its metadata in `<meta>` tags with a `property` attribute starting with `og:`, e.g. `<meta property="og:title" content="…">`. To make these properties easier to use, the leading `og:` is stripped from all property names, so the basic `og:title` property becomes `title`, and the structured `og:image:width` property becomes `image:width`.
 * @module open-graph
 * @see {@link https://ogp.me} for the Open Graph protocol specification.
 */

/**
 * The prefix shared by all Open Graph property names.
 * @type {string}
 * @constant
 */
const ogPropertyPrefix = 'og:';

/**
 * The names of the standard properties defined by the Open Graph protocol, with the leading `og:` prefix stripped.
 * @type {string[]}
 * @see {@link https://ogp.me} for the Open Graph protocol specification.
 */
export const standardPropertyNames = [
    // basic properties
    'title',
    'type',
    'image',
    'url',
    'description',
    'site_name',
    'locale',
    'locale:alternate',
    'determiner',
    'audio',
    'video',
    // structured properties
    'image:url',
    'image:secure_url',
    'image:type',
    'image:width',
    'image:height',
    'image:alt',
    'audio:url',
    'audio:secure_url',
    'audio:type',
    'video:url',
    'video:secure_url',
    'video:type',
    'video:width',
    'video:height',
    'video:alt'
];

/**
 * Build a new empty Open Graph metadata object, i.e. an object with all the standard Open Graph properties set to empty strings.
 * @returns {openGraphObject} A plain object with a key for every standard Open Graph property, each set to an empty string.
 */
export function emptyOpenGraphObject(){
    const ans = {};
    for(const propertyName of standardPropertyNames){
        ans[propertyName] = '';
    }
    return ans;
}

/**
 * Test whether or not a value is an Open Graph property name, i.e. a string starting with `og:`.
 * @param {*} property - the value to test.
 * @returns {boolean}
 */
export function isOpenGraphProperty(property){
    if(typeof property !== 'string'){
        return false;
    }
    return property.trim().slice(0, ogPropertyPrefix.length).toLowerCase() === ogPropertyPrefix;
}

/**
 * Normalise an Open Graph property name by removing the `og:` prefix (if present), trimming any surrounding white space, and converting it to lower case.
 * @param {*} property - the property name to normalise, with or without the `og:` prefix.
 * @returns {?string} The normalised property name, or `null` if the passed value does not contain a usable property name.
 */
export function normaliseOpenGraphPropertyName(property){
    if(typeof property !== 'string'){
        return null;
    }
    let name = property.trim();
    if(name.slice(0, ogPropertyPrefix.length).toLowerCase() === ogPropertyPrefix){
        name = name.slice(ogPropertyPrefix.length);
    }
    name = name.trim().toLowerCase();
    return name.length > 0 ? name : null;
}
