/**
 * Adds the RGB of an indirect source to the value, scaled down by the coverage in its alpha.
 *
 * @param {Node<vec3>} value - The radiance or irradiance gathered by the material.
 * @param {?Node<vec4>} source - The indirect source, or `null` for none.
 * @return {Node<vec3>} The combined value.
 */
export const applyIndirectCoverage = ( value, source ) => source !== null ? value.mul( source.a.oneMinus() ).add( source.rgb ) : value;

/**
 * Returns the indirect diffuse source of the context, see `builtinIndirectDiffuseContext()`. Materials with `transparent` enabled are skipped.
 *
 * @param {NodeBuilder} builder - The current node builder.
 * @return {?Node<vec4>} The indirect diffuse source, or `null` for none.
 */
export const getIndirectDiffuseNode = ( { context, material } ) => context.indirectDiffuse && material.transparent !== true ? context.indirectDiffuse.toVar() : null;

/**
 * Returns the indirect specular source of the context, see `builtinIndirectSpecularContext()`. Materials with `transparent` enabled are skipped.
 *
 * @param {NodeBuilder} builder - The current node builder.
 * @return {?Node<vec4>} The indirect specular source, or `null` for none.
 */
export const getIndirectSpecularNode = ( { context, material } ) => context.indirectSpecular && material.transparent !== true ? context.indirectSpecular.toVar() : null;
