"""Public App Store privacy and support pages; no sign-in required."""
from django.shortcuts import render
from django.views.decorators.http import require_safe

CONTACT_EMAIL = 'cwwantong@gmail.com'


@require_safe
def privacy(request):
    return render(request, 'public/privacy.html', {'contact_email': CONTACT_EMAIL})


@require_safe
def support(request):
    return render(request, 'public/support.html', {'contact_email': CONTACT_EMAIL})
