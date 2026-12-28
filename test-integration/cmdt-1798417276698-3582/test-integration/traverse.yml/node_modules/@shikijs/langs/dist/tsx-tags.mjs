import tsx from './tsx.mjs'
import es_tag_css from './es-tag-css.mjs'
import es_tag_glsl from './es-tag-glsl.mjs'
import es_tag_graphql from './es-tag-graphql.mjs'
import es_tag_html from './es-tag-html.mjs'
import es_tag_sql from './es-tag-sql.mjs'
import es_tag_xml from './es-tag-xml.mjs'

const lang = Object.freeze(JSON.parse("{\"displayName\":\"TSX with Tags\",\"name\":\"tsx-tags\",\"patterns\":[{\"include\":\"source.tsx\"}],\"scopeName\":\"source.tsx.tags\",\"embeddedLangs\":[\"tsx\",\"es-tag-css\",\"es-tag-glsl\",\"es-tag-graphql\",\"es-tag-html\",\"es-tag-sql\",\"es-tag-xml\"]}"))

export default [
...tsx,
...es_tag_css,
...es_tag_glsl,
...es_tag_graphql,
...es_tag_html,
...es_tag_sql,
...es_tag_xml,
lang
]
