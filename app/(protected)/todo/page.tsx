import { PageHeader } from "@/components/page-header";
import { TodoForm } from "@/components/forms/todo-form";
import { getMessages } from "@/lib/i18n";
import { getLanguage } from "@/lib/server/i18n";
import { getGlobalTodos } from "@/lib/server/queries";

export default async function TodoPage() {
  const lang = await getLanguage();
  const messages = getMessages(lang);
  const { todos, version } = await getGlobalTodos();

  return (
    <>
      <PageHeader
        title={messages.todo.pageTitle}
        description={messages.todo.description}
        backHref="/calendar"
        backLabel={messages.meta.back}
      />
      <TodoForm initialItems={todos} initialVersion={version} />
    </>
  );
}
