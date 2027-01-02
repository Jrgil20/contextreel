import tseslint from 'typescript-eslint'
const r=(files,group,message)=>({files,languageOptions:{parser:tseslint.parser,parserOptions:{ecmaFeatures:{jsx:true}}},rules:{'no-restricted-imports':['error',{patterns:[{group,message}]}]}})
export default [{files:['**/*.{ts,tsx}'],languageOptions:{parser:tseslint.parser,parserOptions:{ecmaFeatures:{jsx:true}}}},{linterOptions:{reportUnusedDisableDirectives:'off'}},
r(['**/src/domain/**/*.ts'],['**/application/**','**/infrastructure/**','**/presentation/**'],'Domain must not import from outer layers.'),
r(['**/src/application/**/*.ts'],['**/infrastructure/**','**/presentation/**'],'Application must not import from infrastructure or presentation.'),
r(['**/src/infrastructure/**/*.ts'],['**/presentation/**'],'Infrastructure must not import from presentation.')]
