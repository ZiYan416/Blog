import { writeArticle } from "../write"

export function POST(request: Request) {
  return writeArticle(request)
}
