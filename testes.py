"""Testes do cérebro. Rodar:  python testes.py"""

import unittest

import cerebro

AGORA = "2026-12-08T20:16:00"  # terça-feira


def acao(texto, atalhos=None):
    return cerebro.processar(texto, AGORA, atalhos)["acao"]


def resposta(texto, atalhos=None):
    return cerebro.processar(texto, AGORA, atalhos)["resposta"]


class TestesCerebro(unittest.TestCase):
    def test_hora_e_data(self):
        self.assertEqual(resposta("que horas são"), "Agora são 20 horas e 16 minutos.")
        self.assertEqual(resposta("que dia é hoje"),
                         "Hoje é terça-feira, 8 de dezembro de 2026.")

    def test_abrir_site_conhecido(self):
        self.assertEqual(acao("abrir youtube")["url"], "https://www.youtube.com")
        # o GitHub agora abre a página inicial, não o perfil pessoal
        self.assertEqual(acao("abrir github")["url"], "https://github.com")

    def test_abrir_qualquer_site(self):
        self.assertEqual(acao("abrir globo.com")["url"], "https://globo.com")
        self.assertEqual(acao("abra o site https://exemplo.com.br/a?b=1")["url"],
                         "https://exemplo.com.br/a?b=1")
        self.assertEqual(acao("abrir globo ponto com")["url"], "https://globo.com")

    def test_site_desconhecido_vira_pesquisa(self):
        self.assertIn("google.com/search?q=banana", acao("abrir banana")["url"])

    def test_nao_existem_links_pessoais_no_codigo(self):
        # sem atalho criado, "jobbol" não abre nenhuma página pessoal: vira pesquisa
        self.assertIn("google.com/search", acao("abrir jobbol")["url"])
        for url in cerebro.SITES.values():
            self.assertNotIn("danilor19977", url)

    def test_atalhos_pessoais(self):
        a = acao("criar atalho banco https://meubanco.com.br")
        self.assertEqual(a, {"tipo": "salvar_atalho", "nome": "banco",
                             "url": "https://meubanco.com.br"})
        self.assertEqual(acao("abrir banco", {"banco": "https://meubanco.com.br"})["url"],
                         "https://meubanco.com.br")
        self.assertEqual(acao("apagar atalho banco", {"banco": "https://x.com"})["tipo"],
                         "apagar_atalho")

    def test_bloqueia_links_perigosos(self):
        self.assertIsNone(acao("criar atalho mau javascript:alert(1)"))
        self.assertIsNone(acao("criar atalho mau file:///etc/passwd"))
        # atalho enviado por um cliente malicioso é ignorado
        r = acao("abrir mau", {"mau": "javascript:alert(1)"})
        self.assertIn("google.com/search", r["url"])

    def test_pesquisa_youtube_mapa(self):
        self.assertIn("q=python%20para%20iniciantes",
                      acao("pesquisar python para iniciantes")["url"])
        self.assertIn("search_query=lofi", acao("tocar lofi no youtube")["url"])
        self.assertIn("query=Ponta%20Grossa", acao("mapa de Ponta Grossa")["url"])

    def test_calculadora(self):
        self.assertEqual(resposta("quanto é 15 vezes 8"), "O resultado é 120.")
        self.assertEqual(resposta("2 + 2"), "O resultado é 4.")
        self.assertEqual(resposta("calcule 10 dividido por 4"), "O resultado é 2,5.")
        self.assertEqual(resposta("quanto é 5 ao quadrado"), "O resultado é 25.")
        self.assertIn("zero", resposta("quanto é 5 dividido por 0"))

    def test_calculadora_nao_executa_codigo(self):
        self.assertIn("Não entendi", resposta("quanto é __import__('os')"))
        self.assertIn("Não entendi", resposta("quanto é 9 elevado a 9999999"))

    def test_estoque(self):
        self.assertEqual(acao("estoque")["url"], "/estoque")
        self.assertEqual(acao("abrir estoque")["url"], "/estoque")
        self.assertEqual(acao("controle de estoque")["url"], "/estoque")
        self.assertEqual(acao("abrir meu estoque")["url"], "/estoque")
        self.assertIn("estoque", resposta("ajuda"))

    def test_fiado(self):
        self.assertEqual(acao("fiado")["url"], "/fiado")
        self.assertEqual(acao("abrir meu fiado")["url"], "/fiado")
        self.assertEqual(acao("controle de fiado")["url"], "/fiado")
        self.assertIn("fiado", resposta("ajuda"))

    def test_preco_certo(self):
        self.assertEqual(acao("preço certo")["url"], "/preco")
        self.assertEqual(acao("preco certo")["url"], "/preco")
        self.assertEqual(acao("abrir preço certo")["url"], "/preco")
        self.assertEqual(acao("precificação")["url"], "/preco")
        self.assertEqual(acao("abrir preco certo")["url"], "/preco")
        self.assertIn("preço certo", resposta("ajuda"))

    def test_entradas_estranhas(self):
        self.assertIn("Não ouvi", resposta(""))
        self.assertIn("Não ouvi", cerebro.processar(None)["resposta"])
        self.assertIn("Não entendi", resposta("blablabla"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
