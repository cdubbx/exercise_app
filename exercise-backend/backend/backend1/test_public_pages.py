from django.test import TestCase


class PublicPagesTests(TestCase):
    def test_public_pages_work_without_login_and_link_to_each_other(self):
        for path, title in [('/privacy/', 'Privacy policy'), ('/support/', 'How can we help?')]:
            response = self.client.get(path)
            self.assertContains(response, title)
            self.assertContains(response, 'mailto:cwwantong@gmail.com')
            self.assertContains(response, 'href="/privacy/"')
            self.assertContains(response, 'href="/support/"')
            self.assertEqual(self.client.post(path).status_code, 405)
