"""Publica uma release semântica para cada PR integrado à main."""

import json
import os
import re
import subprocess


VERSION_TAG = re.compile(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")
CONVENTIONAL_HEADER = re.compile(r"([a-z][a-z-]*)(?:\([^)]+\))?(!)?: .+")
BREAKING_CHANGE = re.compile(r"^BREAKING[ -]CHANGE: \S", re.MULTILINE)
WORKFLOW_PATH = ".github/workflows/publicar-release.yml"
INITIAL_NOTES = """Primeira versão publicada pelo fluxo automático de releases do MyFinances.

- Monorepositório unificado reunindo frontend Next.js (`apps/web`) e API NestJS (`apps/api`).
- Versionamento semântico automático para cada PR integrado à branch `main`.

[Abrir o MyFinances](https://my-finances-front.vercel.app)"""


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def api_items(path):
    pages = json.loads(output("gh", "api", "--paginate", "--slurp", path))
    return [item for page in pages for item in page]


def latest_release(repository):
    """Retorna a maior release estável no formato vX.Y.Z já publicada."""
    versions = []
    for release in api_items(f"repos/{repository}/releases?per_page=100"):
        tag = release["tag_name"]
        match = VERSION_TAG.fullmatch(tag)
        if match and not release["draft"] and not release["prerelease"]:
            versions.append((tuple(map(int, match.groups())), tag))
    return max(versions, default=None)


def release_level(message):
    """Mapeia uma mensagem Conventional Commits para o nível de incremento (0=patch, 1=minor, 2=major)."""
    header = CONVENTIONAL_HEADER.match(message)
    if (header and header.group(2)) or BREAKING_CHANGE.search(message):
        return 2
    if header and header.group(1) == "feat":
        return 1
    return 0


def next_version(version, level):
    major, minor, patch = version
    if level == 2:
        return major + 1, 0, 0
    if level == 1:
        return major, minor + 1, 0
    return major, minor, patch + 1


def publish(repository, tag, commit, notes):
    # Uma tentativa interrompida pode deixar a tag no remoto. Só é seguro
    # reaproveitá-la quando ela aponta exatamente para o mesmo commit.
    if output("git", "tag", "--list", tag):
        if output("git", "rev-parse", f"{tag}^{{commit}}") != commit:
            raise RuntimeError(f"A tag {tag} já aponta para outro commit.")

    print(
        output(
            "gh", "release", "create", tag, "--repo", repository,
            "--target", commit, "--title", tag, "--notes", notes, "--latest",
        ),
        flush=True,
    )


def main():
    repository = os.environ["GITHUB_REPOSITORY"]
    history = output("git", "rev-list", "--first-parent", "HEAD").splitlines()
    latest = latest_release(repository)

    if latest:
        version, previous_tag = latest
        previous_commit = output("git", "rev-parse", f"{previous_tag}^{{commit}}")
    else:
        version, previous_tag = (1, 0, 0), "v1.0.0"
        # Caso ainda não exista nenhuma release vX.Y.Z, o commit que adicionou
        # o workflow define a base inicial do histórico automatizado.
        additions = output(
            "git", "log", "--first-parent", "--diff-merges=first-parent",
            "--diff-filter=A", "--no-patch", "--format=%H", "--", WORKFLOW_PATH,
        ).splitlines()
        previous_commit = additions[-1]
        publish(repository, previous_tag, previous_commit, INITIAL_NOTES)

    # O histórico first-parent da main define a ordem exata mesmo quando duas
    # execuções entram na fila fora de ordem. Um rebase pode adicionar vários
    # commits pertencentes ao mesmo PR.
    pending = history[:history.index(previous_commit)][::-1]
    for index, commit in enumerate(pending):
        related = api_items(f"repos/{repository}/commits/{commit}/pulls?per_page=100")
        merged = [item for item in related if item["merged_at"] and item["base"]["ref"] == "main"]
        pull = next((item for item in merged if item["merge_commit_sha"] == commit), None)
        if pull is None:
            # Só pule quando o GitHub confirmar o PR de um rebase cujo commit
            # final será processado adiante. Uma associação ausente exige nova tentativa.
            if any(item["merge_commit_sha"] in pending[index + 1:] for item in merged):
                continue
            raise RuntimeError(f"O GitHub ainda não associou {commit} a um PR da main.")

        number = pull["number"]
        commits = api_items(f"repos/{repository}/pulls/{number}/commits?per_page=100")
        level = max(
            [release_level(pull["title"])]
            + [release_level(item["commit"]["message"]) for item in commits],
        )
        version = next_version(version, level)
        tag = "v" + ".".join(map(str, version))
        comparison = f"https://github.com/{repository}/compare/{previous_tag}...{tag}"
        notes = f"- {pull['title']} ([#{number}]({pull['html_url']}))\n\n[Comparar versões]({comparison})"
        publish(repository, tag, commit, notes)
        previous_tag = tag

    if not pending and latest:
        print(f"{previous_tag} já cobre a main. Nenhuma release nova.")


if __name__ == "__main__":
    main()
