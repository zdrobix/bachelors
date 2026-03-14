import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { HomePageComponent } from './features/main/home-page/home-page.component';
import { CautaComponent } from './features/main/cauta/cauta.component';
import { BibliotecaComponent } from './features/main/biblioteca/biblioteca.component';
import { TutorialComponent } from './features/main/tutorial/tutorial.component';

const routes: Routes = [
  { path: 'acasa', component: HomePageComponent },
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: 'cauta', component: CautaComponent },
  { path: 'biblioteca', component: BibliotecaComponent },
  { path: 'tutorial', component: TutorialComponent }


];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
