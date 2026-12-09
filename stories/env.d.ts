declare module '*.css'
declare module '*.jpg?no-inline' {
  const src: string
  export default src
}
